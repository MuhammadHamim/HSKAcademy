import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { GrammarModel } from "./grammar.model.js";
import { IGrammarDocument } from "./grammar.interface.js";

@injectable()
export class GrammarRepository extends BaseRepository<IGrammarDocument> {
  constructor() {
    super(GrammarModel);
  }

  async findByLesson(lessonId: string) {
    return GrammarModel.find({ lesson: lessonId })
      .select({ __v: 0 })
      .sort({ order: 1 })
      .lean()
      .exec();
  }
  async upsertByOrder(
    courseId: string,
    lessonId: string,
    order: number,
    data: Partial<IGrammarDocument>,
  ) {
    return GrammarModel.findOneAndUpdate(
      { course: courseId, lesson: lessonId, order },
      { $set: { ...data, course: courseId, lesson: lessonId, order } },
      { upsert: true, new: true },
    ).exec();
  }
}
