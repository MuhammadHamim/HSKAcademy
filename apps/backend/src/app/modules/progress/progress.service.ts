import { inject, injectable } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { IProgressDocument } from "./progress.model.js";
import { ProgressRepository } from "./progress.repository.js";
import {
  ITrackExerciseAttemptInput,
  ITrackLessonTabProgressInput,
} from "./progress.interface.js";

@injectable()
export class ProgressService extends BaseService<
  IProgressDocument,
  ProgressRepository
> {
  constructor(@inject(ProgressRepository) repository: ProgressRepository) {
    super(repository);
  }

  async getMyProgress(userId: string, courseId?: string) {
    if (courseId) {
      return this.repository.findByUserAndCourse(userId, courseId);
    }

    return this.repository.findByUser(userId);
  }

  async trackLessonTab(userId: string, payload: ITrackLessonTabProgressInput) {
    return this.repository.markLessonTab(
      userId,
      payload.course,
      payload.lesson,
      payload.tab,
      payload.completed ?? true,
    );
  }

  async trackExerciseAttempt(
    userId: string,
    payload: ITrackExerciseAttemptInput,
  ) {
    return this.repository.markExerciseAttempt(
      userId,
      payload.course,
      payload.lesson,
      payload.exercise,
      payload.section,
      payload.correct,
    );
  }
}
