import { injectable, inject } from "tsyringe";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import config from "@/app/config/index.js";
import AppError from "@/lib/errors/AppError.js";
import { isMongoStorageQuotaError } from "@/lib/errors/mongo.error.js";
import logger from "@/lib/logger.js";
import {
  IAdminDocument,
  IAdminSafe,
} from "@/app/modules/admin/admin.interface.js";
import {
  IForgotPasswordInput,
  IForgotPasswordResult,
  IJwtAuthPayload,
  ILoginInput,
  ILoginResult,
  IRegisterLearnerInput,
  IRefreshResult,
  IResetPasswordInput,
  TAuthRole,
} from "./auth.interface.js";
import { IUserDocument, IUserSafe } from "@/app/modules/user/user.interface.js";
import { AuthRepository } from "./auth.repository.js";

@injectable()
export class AuthService {
  constructor(
    @inject(AuthRepository) private readonly authRepository: AuthRepository,
  ) {}

  private normalizeLoginEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  async login({ email, password, role }: ILoginInput): Promise<ILoginResult> {
    const normalizedEmail = this.normalizeLoginEmail(email);

    if (role === "admin") {
      return this.loginAdmin({ email: normalizedEmail, password });
    }

    if (role === "learner") {
      return this.loginLearner({ email: normalizedEmail, password });
    }

    const admin =
      await this.authRepository.findAdminByEmailWithPassword(normalizedEmail);

    if (admin && (await bcrypt.compare(password, admin.passwordHash))) {
      if (admin.status !== "active") {
        throw new AppError(403, "Admin account is inactive");
      }

      const accessToken = this.generateAccessToken(admin, "admin");
      const refreshToken = this.generateRefreshToken(admin, "admin");

      await this.touchLastLoginBestEffort(String(admin._id), "admin");

      return {
        accessToken,
        refreshToken,
        user: this.toSafeAdmin(admin),
      };
    }

    return this.loginLearner({ email: normalizedEmail, password });
  }

  async loginAdmin({ email, password }: ILoginInput): Promise<ILoginResult> {
    const normalizedEmail = this.normalizeLoginEmail(email);
    const admin =
      await this.authRepository.findAdminByEmailWithPassword(normalizedEmail);

    if (!admin) throw new AppError(401, "Invalid credentials");
    if (admin.status !== "active") {
      throw new AppError(403, "Admin account is inactive");
    }

    const isMatch = await bcrypt.compare(password, admin.passwordHash);
    if (!isMatch) throw new AppError(401, "Invalid credentials");

    const accessToken = this.generateAccessToken(admin, "admin");
    const refreshToken = this.generateRefreshToken(admin, "admin");

    await this.touchLastLoginBestEffort(String(admin._id), "admin");

    return {
      accessToken,
      refreshToken,
      user: this.toSafeAdmin(admin),
    };
  }

  async loginLearner({ email, password }: ILoginInput): Promise<ILoginResult> {
    const normalizedEmail = this.normalizeLoginEmail(email);
    const user =
      await this.authRepository.findLearnerByEmailWithPassword(normalizedEmail);

    if (!user) throw new AppError(401, "Invalid credentials");
    if (user.status !== "active") {
      throw new AppError(403, "Learner account is inactive");
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) throw new AppError(401, "Invalid credentials");

    const accessToken = this.generateAccessToken(user, "learner");
    const refreshToken = this.generateRefreshToken(user, "learner");

    await this.touchLastLoginBestEffort(String(user._id), "learner");

    return {
      accessToken,
      refreshToken,
      user: this.toSafeLearner(user),
    };
  }

  async registerLearner({
    email,
    name,
    password,
  }: IRegisterLearnerInput): Promise<ILoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const existing =
      await this.authRepository.findLearnerByEmailWithPassword(normalizedEmail);

    if (existing) {
      throw new AppError(409, "Learner email already exists");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const learner = await this.authRepository.createLearner({
      email: normalizedEmail,
      name,
      passwordHash,
    });

    const accessToken = this.generateAccessToken(learner, "learner");
    const refreshToken = this.generateRefreshToken(learner, "learner");

    await this.touchLastLoginBestEffort(String(learner._id), "learner");

    return {
      accessToken,
      refreshToken,
      user: this.toSafeLearner(learner),
    };
  }

  async forgotPassword({
    email,
  }: IForgotPasswordInput): Promise<IForgotPasswordResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const learner =
      await this.authRepository.findLearnerByEmailWithPassword(normalizedEmail);

    if (!learner || learner.status !== "active") {
      return { issued: true };
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");
    const resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await this.authRepository.saveLearnerPasswordResetToken(
      String(learner._id),
      resetTokenHash,
      resetTokenExpiresAt,
    );

    if (config.NODE_ENV === "production") {
      return { issued: true };
    }

    return { issued: true, resetToken };
  }

  async resetPassword({ token, password }: IResetPasswordInput): Promise<void> {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const learner =
      await this.authRepository.findLearnerByPasswordResetTokenHash(tokenHash);

    if (!learner) {
      throw new AppError(400, "Reset token is invalid or expired");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await this.authRepository.updateLearnerPassword(
      String(learner._id),
      passwordHash,
    );
  }

  async refresh(refreshToken: string): Promise<IRefreshResult> {
    try {
      const decoded = jwt.verify(
        refreshToken,
        config.jwt.refreshSecret,
      ) as IJwtAuthPayload;

      const account = await this.authRepository.findAccountByIdAndRole(
        decoded._id,
        decoded.role,
      );

      if (!account) throw new AppError(401, "User not found");

      if (decoded.tokenVersion !== account.tokenVersion) {
        throw new AppError(401, "Token is no longer valid");
      }

      const accessToken = this.generateAccessToken(account, decoded.role);
      const rotatedRefreshToken = this.generateRefreshToken(
        account,
        decoded.role,
      );

      return {
        accessToken,
        refreshToken: rotatedRefreshToken,
        role: decoded.role,
      };
    } catch {
      throw new AppError(401, "Invalid or expired refresh token");
    }
  }

  private async touchLastLoginBestEffort(id: string, role: TAuthRole) {
    try {
      await this.authRepository.touchLastLogin(id, role);
    } catch (error) {
      if (!isMongoStorageQuotaError(error)) {
        throw error;
      }

      logger.warn(
        { err: error, role, accountId: id },
        "Skipping lastLoginAt update because MongoDB storage quota is exceeded",
      );
    }
  }

  private generateAccessToken(
    user:
      | Pick<IUserDocument, "_id" | "email" | "tokenVersion">
      | Pick<IAdminDocument, "_id" | "email" | "tokenVersion">,
    role: TAuthRole,
  ) {
    const accessJti = crypto.randomUUID();

    return jwt.sign(
      {
        _id: String(user._id),
        email: user.email,
        role,
        tokenVersion: user.tokenVersion,
      },
      config.jwt.accessSecret,
      {
        expiresIn: config.jwt.accessExpiresIn as jwt.SignOptions["expiresIn"],
        jwtid: accessJti,
      },
    );
  }

  private generateRefreshToken(
    user:
      | Pick<IUserDocument, "_id" | "email" | "tokenVersion">
      | Pick<IAdminDocument, "_id" | "email" | "tokenVersion">,
    role: TAuthRole,
  ) {
    return jwt.sign(
      {
        _id: String(user._id),
        email: user.email,
        role,
        tokenVersion: user.tokenVersion,
      },
      config.jwt.refreshSecret,
      {
        expiresIn: config.jwt.refreshExpiresIn as jwt.SignOptions["expiresIn"],
      },
    );
  }

  private toSafeAdmin(admin: IAdminDocument): IAdminSafe {
    return {
      _id: String(admin._id),
      email: admin.email,
      name: admin.name,
      role: admin.role,
      status: admin.status,
    };
  }

  private toSafeLearner(user: IUserDocument): IUserSafe {
    return {
      _id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    };
  }
}
