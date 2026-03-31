import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { LessonRepository } from "./lesson.repository.js";
import { ILessonDocument } from "./lesson.interface.js";

@injectable()
export class LessonService extends BaseService<
  ILessonDocument,
  LessonRepository
> {
  constructor(@inject(LessonRepository) repository: LessonRepository) {
    super(repository);
  }

  async listByQuery(query: Record<string, unknown>) {
    return new QueryBuilder(this.repository.getModel(), query)
      .filter(["course", "type", "isPublished"])
      .sort("order")
      .paginate()
      .lean()
      .execute();
  }

  async getById(id: string) {
    const lesson = await this.repository.findById(id);
    if (!lesson) throw new AppError(404, "Lesson not found");
    return lesson;
  }

  async getByOrder(courseId: string, order: number) {
    const lesson = await this.repository.findByOrder(courseId, order);
    if (!lesson) throw new AppError(404, `Lesson ${order} not found`);
    return lesson;
  }

  async togglePublish(id: string) {
    const lesson = await this.repository.findById(id);
    if (!lesson) throw new AppError(404, "Lesson not found");
    return this.repository.update(id, { isPublished: !lesson.isPublished });
  }
}
