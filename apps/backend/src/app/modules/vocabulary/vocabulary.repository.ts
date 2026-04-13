import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { VocabularyModel } from "./vocabulary.model.js";
import { IVocabularyDocument } from "./vocabulary.interface.js";

@injectable()
export class VocabularyRepository extends BaseRepository<IVocabularyDocument> {
  constructor() {
    super(VocabularyModel);
  }

  async findByLesson(lessonId: string) {
    return VocabularyModel.find({ lesson: lessonId })
      .select({ __v: 0 })
      .sort({ order: 1 })
      .lean()
      .exec();
  }

  async findCharacterSourceByLesson(lessonId: string) {
    return VocabularyModel.find({ lesson: lessonId })
      .select({ _id: 0, titleZh: 1, pinyin: 1, updatedAt: 1 })
      .sort({ order: 1 })
      .lean()
      .exec();
  }

  async upsertByOrder(
    courseId: string,
    lessonId: string,
    order: number,
    data: Partial<IVocabularyDocument>,
  ) {
    return VocabularyModel.findOneAndUpdate(
      { course: courseId, lesson: lessonId, order },
      { $set: { ...data, course: courseId, lesson: lessonId, order } },
      { upsert: true, new: true },
    ).exec();
  }
}
