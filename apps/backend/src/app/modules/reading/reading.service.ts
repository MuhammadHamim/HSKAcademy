import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import type {
  ICreateReadingInput,
  IReadingDocument,
} from "./reading.interface.js";
import { ReadingRepository } from "./reading.repository.js";

function toObjectId(id: string, field: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, `${field} must be a valid ObjectId.`);
  }

  return new Types.ObjectId(id);
}

@injectable()
export class ReadingService extends BaseService<
  IReadingDocument,
  ReadingRepository
> {
  constructor(@inject(ReadingRepository) repository: ReadingRepository) {
    super(repository);
  }

  async create(data: ICreateReadingInput) {
    try {
      const lessonId = data.lesson;
      if (!lessonId) {
        throw new AppError(400, "Lesson is required for reading creation.");
      }

      const duplicate = await this.repository.checkExists({
        lesson: lessonId,
        order: data.order,
      });

      if (duplicate) {
        throw new AppError(
          409,
          `Reading order ${data.order} already exists in this lesson. Use a unique order.`,
        );
      }

      const createPayload = {
        ...data,
        course: toObjectId(data.course, "course"),
        lesson: toObjectId(data.lesson, "lesson"),
      };

      return await this.repository.create(createPayload);
    } catch (error) {
      this.handleError(error);
    }
  }

  async listByLesson(lessonId: string) {
    return this.repository.findByLesson(lessonId);
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["lesson", "course"])
      .sort("order")
      .lean();

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }
}
