import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { LessonModel } from "./lesson.model.js";
import { ILessonDocument } from "./lesson.interface.js";

@injectable()
export class LessonRepository extends BaseRepository<ILessonDocument> {
  constructor() {
    super(LessonModel);
  }

  async findByCourse(courseId: string) {
    return LessonModel.find({ course: courseId })
      .sort({ order: 1 })
      .lean()
      .exec();
  }
  async findByOrder(courseId: string, order: number) {
    return LessonModel.findOne({ course: courseId, order }).lean().exec();
  }
}
