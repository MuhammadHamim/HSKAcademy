import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import type {
  ICreateVocabularyInput,
  IVocabularyDocument,
} from "./vocabulary.interface.js";
import { VocabularyRepository } from "./vocabulary.repository.js";

function toObjectId(id: string, field: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, `${field} must be a valid ObjectId.`);
  }

  return new Types.ObjectId(id);
}

@injectable()
export class VocabularyService extends BaseService<
  IVocabularyDocument,
  VocabularyRepository
> {
  constructor(@inject(VocabularyRepository) repository: VocabularyRepository) {
    super(repository);
  }

  async create(data: ICreateVocabularyInput) {
    try {
      const lessonId = data.lesson;
      if (!lessonId) {
        throw new AppError(400, "Lesson is required for vocabulary creation.");
      }

      const titleZh = data.titleZh.trim();
      const duplicate = await this.repository.checkExists({
        lesson: lessonId,
        titleZh,
      });

      if (duplicate) {
        throw new AppError(
          409,
          `Vocabulary "${titleZh}" already exists in this lesson.`,
        );
      }

      const createPayload: Partial<IVocabularyDocument> = {
        titleZh,
        pinyin: data.pinyin,
        titleEn: data.titleEn,
        partsOfSpeech: data.partsOfSpeech,
        audioUrl: data.audioUrl,
        order: data.order,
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
