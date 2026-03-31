import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import type {
  ICreateGrammarInput,
  IGrammarDocument,
} from "./grammar.interface.js";
import { GrammarRepository } from "./grammar.repository.js";

function toObjectId(id: string, field: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, `${field} must be a valid ObjectId.`);
  }

  return new Types.ObjectId(id);
}

@injectable()
export class GrammarService extends BaseService<
  IGrammarDocument,
  GrammarRepository
> {
  constructor(@inject(GrammarRepository) repository: GrammarRepository) {
    super(repository);
  }

  async create(data: ICreateGrammarInput) {
    try {
      const lessonId = data.lesson;
      if (!lessonId) {
        throw new AppError(400, "Lesson is required for grammar creation.");
      }

      const structure = data.structure.trim();
      const duplicate = await this.repository.checkExists({
        lesson: lessonId,
        structure,
      });

      if (duplicate) {
        throw new AppError(
          409,
          `Grammar structure "${structure}" already exists in this lesson.`,
        );
      }

      const createPayload: Partial<IGrammarDocument> = {
        title: data.title,
        order: data.order,
        explanation: data.explanation,
        structure,
        examples: data.examples,
        course: toObjectId(data.course, "course"),
        lesson: toObjectId(data.lesson, "lesson"),
        ...(data.reading
          ? { reading: toObjectId(data.reading, "reading") }
          : {}),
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
      .filter(["lesson", "course", "reading"])
      .sort("order")
      .lean();

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }
}
