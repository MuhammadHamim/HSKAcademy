import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import { ExerciseModel } from "./exercise.model.js";
import { IExerciseDocument } from "./exercise.interface.js";

@injectable()
export class ExerciseRepository extends BaseRepository<IExerciseDocument> {
  constructor() {
    super(ExerciseModel);
  }

  async findByLesson(lessonId: string, type?: string) {
    const where: Record<string, unknown> = { lesson: lessonId };
    if (type) where.type = type;

    return ExerciseModel.find(where)
      .select({ __v: 0 })
      .sort({ order: 1, section: 1 })
      .lean()
      .exec();
  }
}
