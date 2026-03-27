import { injectable } from "tsyringe";
import { AdminModel } from "@/app/modules/admin/admin.model.js";
import { UserModel } from "@/app/modules/user/user.model.js";
import { TAuthRole } from "./auth.interface.js";

@injectable()
export class AuthRepository {
  async findAdminByEmailWithPassword(email: string) {
    return AdminModel.findOne({ email: email.toLowerCase() })
      .select("+passwordHash")
      .exec();
  }

  async findLearnerByEmailWithPassword(email: string) {
    return UserModel.findOne({ email: email.toLowerCase() })
      .select("+passwordHash")
      .exec();
  }

  async findAccountByIdAndRole(id: string, role: TAuthRole) {
    return role === "admin"
      ? AdminModel.findById(id).exec()
      : UserModel.findById(id).exec();
  }

  async touchLastLogin(id: string, role: TAuthRole) {
    if (role === "admin") {
      await AdminModel.findByIdAndUpdate(id, {
        lastLoginAt: new Date(),
      }).exec();
      return;
    }

    await UserModel.findByIdAndUpdate(id, { lastLoginAt: new Date() }).exec();
  }
}
