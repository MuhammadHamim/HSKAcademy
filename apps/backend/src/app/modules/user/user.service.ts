import { injectable, inject } from "tsyringe";
import bcrypt from "bcryptjs";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import {
  ICreateLearnerInput,
  ThemePreference,
  IUserDocument,
  IUserSafe,
  IUpdateLearnerInput,
} from "./user.interface.js";
import { UserRepository } from "./user.repository.js";

@injectable()
export class UserService extends BaseService<IUserDocument, UserRepository> {
  constructor(@inject(UserRepository) repository: UserRepository) {
    super(repository);
  }

  async listByQuery(query: Record<string, unknown>) {
    return new QueryBuilder(this.repository.getModel(), query)
      .search(["email", "name"])
      .filter(["status"])
      .sort("createdAt")
      .paginate()
      .lean()
      .execute();
  }

  async createLearner(payload: ICreateLearnerInput) {
    const email = payload.email.trim().toLowerCase();
    const exists = await this.repository.findByEmail(email);
    if (exists) {
      throw new AppError(409, "Learner email already exists");
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);

    return this.repository.create({
      email,
      name: payload.name,
      passwordHash,
      status: "active",
      role: "learner",
      themePreference: "system",
    } as Partial<IUserDocument>);
  }

  async getThemePreference(userId: string): Promise<ThemePreference> {
    const user = await this.repository.findById(userId);
    if (!user) {
      throw new AppError(404, "Learner not found");
    }

    return user.themePreference ?? "system";
  }

  async updateThemePreference(
    userId: string,
    theme: ThemePreference,
  ): Promise<ThemePreference> {
    const user = await this.repository.findById(userId);
    if (!user) {
      throw new AppError(404, "Learner not found");
    }

    user.themePreference = theme;
    await user.save();

    return user.themePreference ?? "system";
  }

  async updateLearner(id: string, payload: IUpdateLearnerInput) {
    const user = await this.repository.findById(id);
    if (!user) {
      throw new AppError(404, "Learner not found");
    }

    if (payload.email) {
      const nextEmail = payload.email.trim().toLowerCase();
      const duplicate = await this.repository.findByEmail(nextEmail);
      if (duplicate && String(duplicate._id) !== String(user._id)) {
        throw new AppError(409, "Learner email already exists");
      }

      user.email = nextEmail;
    }

    if (payload.name) {
      user.name = payload.name;
    }

    if (payload.status) {
      user.status = payload.status;
    }

    if (payload.password) {
      user.passwordHash = await bcrypt.hash(payload.password, 10);
      user.tokenVersion += 1;
    }

    await user.save();
    return user;
  }

  toSafeUser(user: IUserDocument): IUserSafe {
    return {
      _id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      themePreference: user.themePreference ?? "system",
    };
  }
}
