import { injectable, inject } from "tsyringe";
import bcrypt from "bcryptjs";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import {
  IAdminDocument,
  IAdminSafe,
  ICreateAdminInput,
  IUpdateAdminInput,
} from "./admin.interface.js";
import { AdminRepository } from "./admin.repository.js";

@injectable()
export class AdminService extends BaseService<IAdminDocument, AdminRepository> {
  constructor(@inject(AdminRepository) repository: AdminRepository) {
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

  async createAdmin(payload: ICreateAdminInput) {
    const exists = await this.repository.findByEmail(payload.email);
    if (exists) {
      throw new AppError(409, "Admin email already exists");
    }

    const passwordHash = await bcrypt.hash(payload.password, 10);
    return this.repository.create({
      email: payload.email,
      name: payload.name,
      passwordHash,
      createdBy: payload.createdBy,
    } as Partial<IAdminDocument>);
  }

  async updateAdmin(id: string, payload: IUpdateAdminInput) {
    const nextPayload: IUpdateAdminInput = { ...payload };

    if (payload.password) {
      const passwordHash = await bcrypt.hash(payload.password, 10);
      (nextPayload as Record<string, unknown>).passwordHash = passwordHash;
      delete nextPayload.password;
    }

    const updated = await this.repository.updateById(id, nextPayload);
    if (!updated) {
      throw new AppError(404, "Admin not found");
    }

    return updated;
  }

  toSafeAdmin(admin: IAdminDocument): IAdminSafe {
    return {
      _id: String(admin._id),
      email: admin.email,
      name: admin.name,
      role: admin.role,
      status: admin.status,
    };
  }
}
