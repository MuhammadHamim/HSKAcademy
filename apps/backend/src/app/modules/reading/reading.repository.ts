import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { ReadingModel } from "./reading.model.js";
import { IReadingDocument } from "./reading.interface.js";

@injectable()
export class ReadingRepository extends BaseRepository<IReadingDocument> {
  constructor() {
    super(ReadingModel);
  }

  async findByLesson(lessonId: string) {
    return ReadingModel.find({ lesson: lessonId })
      .select({ __v: 0 })
      .sort({ order: 1 })
      .lean()
      .exec();
  }
  async upsertByOrder(
    courseId: string,
    lessonId: string,
    order: number,
    data: Partial<IReadingDocument>,
  ) {
    return ReadingModel.findOneAndUpdate(
      { course: courseId, lesson: lessonId, order },
      { $set: { ...data, course: courseId, lesson: lessonId, order } },
      { upsert: true, new: true },
    ).exec();
  }
}
