import { injectable, inject } from "tsyringe";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import config from "@/app/config/index.js";
import AppError from "@/lib/errors/AppError.js";
import {
  IAdminDocument,
  IAdminSafe,
} from "@/app/modules/admin/admin.interface.js";
import {
  IJwtAuthPayload,
  ILoginInput,
  ILoginResult,
  IRefreshResult,
  TAuthRole,
} from "./auth.interface.js";
import { IUserDocument, IUserSafe } from "@/app/modules/user/user.interface.js";
import { AuthRepository } from "./auth.repository.js";

@injectable()
export class AuthService {
  constructor(
    @inject(AuthRepository) private readonly authRepository: AuthRepository,
  ) {}

  async login({ email, password, role }: ILoginInput): Promise<ILoginResult> {
    if (role === "admin") {
      return this.loginAdmin({ email, password });
    }

    if (role === "learner") {
      return this.loginLearner({ email, password });
    }

    const admin = await this.authRepository.findAdminByEmailWithPassword(email);

    if (admin && (await bcrypt.compare(password, admin.passwordHash))) {
      if (admin.status !== "active") {
        throw new AppError(403, "Admin account is inactive");
      }

      const accessToken = this.generateAccessToken(admin, "admin");
      const refreshToken = this.generateRefreshToken(admin, "admin");

      await this.authRepository.touchLastLogin(String(admin._id), "admin");

      return {
        accessToken,
        refreshToken,
        user: this.toSafeAdmin(admin),
      };
    }

    return this.loginLearner({ email, password });
  }

  async loginAdmin({ email, password }: ILoginInput): Promise<ILoginResult> {
    const admin = await this.authRepository.findAdminByEmailWithPassword(email);

    if (!admin) throw new AppError(401, "Invalid credentials");
    if (admin.status !== "active") {
      throw new AppError(403, "Admin account is inactive");
    }

    const isMatch = await bcrypt.compare(password, admin.passwordHash);
    if (!isMatch) throw new AppError(401, "Invalid credentials");

    const accessToken = this.generateAccessToken(admin, "admin");
    const refreshToken = this.generateRefreshToken(admin, "admin");

    await this.authRepository.touchLastLogin(String(admin._id), "admin");

    return {
      accessToken,
      refreshToken,
      user: this.toSafeAdmin(admin),
    };
  }

  async loginLearner({ email, password }: ILoginInput): Promise<ILoginResult> {
    const user =
      await this.authRepository.findLearnerByEmailWithPassword(email);

    if (!user) throw new AppError(401, "Invalid credentials");
    if (user.status !== "active") {
      throw new AppError(403, "Learner account is inactive");
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) throw new AppError(401, "Invalid credentials");

    const accessToken = this.generateAccessToken(user, "learner");
    const refreshToken = this.generateRefreshToken(user, "learner");

    await this.authRepository.touchLastLogin(String(user._id), "learner");

    return {
      accessToken,
      refreshToken,
      user: this.toSafeLearner(user),
    };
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
      return { accessToken };
    } catch {
      throw new AppError(401, "Invalid or expired refresh token");
    }
  }

  private generateAccessToken(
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
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn as jwt.SignOptions["expiresIn"] },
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
