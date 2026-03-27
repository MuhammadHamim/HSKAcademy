import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import { IUserDocument, IUserSafe } from "./user.interface.js";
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
      .execute();
  }

  toSafeUser(user: IUserDocument): IUserSafe {
    return {
      _id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
    };
  }
}
