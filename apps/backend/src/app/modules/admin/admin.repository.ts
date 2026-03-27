import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { AdminModel } from "./admin.model.js";
import { IAdminDocument, IUpdateAdminInput } from "./admin.interface.js";

@injectable()
export class AdminRepository extends BaseRepository<IAdminDocument> {
  constructor() {
    super(AdminModel);
  }

  async findByEmail(email: string) {
    return AdminModel.findOne({ email: email.toLowerCase() }).exec();
  }

  async findByEmailWithPassword(email: string) {
    return AdminModel.findOne({ email: email.toLowerCase() })
      .select("+passwordHash")
      .exec();
  }

  async updateById(id: string, payload: IUpdateAdminInput) {
    return AdminModel.findByIdAndUpdate(id, payload, { new: true }).exec();
  }
}
