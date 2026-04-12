import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import type { AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import {
  ICreateFeedbackInput,
  IFeedbackDocument,
  IUpdateFeedbackStatusInput,
} from "./feedback.interface.js";
import { FeedbackRepository } from "./feedback.repository.js";

@injectable()
export class FeedbackService {
  constructor(
    @inject(FeedbackRepository) private readonly repository: FeedbackRepository,
  ) {}

  async createFeedback(
    actor: NonNullable<AuthRequest["user"]>,
    payload: ICreateFeedbackInput,
  ) {
    if (actor.role !== "learner") {
      throw new AppError(403, "Learner access required");
    }

    return this.repository.create({
      user: new Types.ObjectId(actor._id),
      userName: actor.name,
      userEmail: actor.email,
      category: payload.category,
      message: payload.message.trim(),
      sourcePath: payload.sourcePath?.trim() || undefined,
      status: "new",
    } as Partial<IFeedbackDocument>);
  }

  async listByQuery(query: Record<string, unknown>) {
    return new QueryBuilder(this.repository.getModel(), query)
      .search(["message", "userName", "userEmail", "sourcePath"])
      .filter(["category", "status", "userEmail"])
      .sort("-createdAt")
      .paginate()
      .lean()
      .execute();
  }

  async updateStatus(id: string, payload: IUpdateFeedbackStatusInput) {
    const updated = await this.repository.update(id, {
      status: payload.status,
      adminNote: payload.adminNote?.trim() || undefined,
    } as Partial<IFeedbackDocument>);

    if (!updated) {
      throw new AppError(404, "Feedback not found");
    }

    return updated;
  }
}
