import { inject, injectable } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { IProgressDocument } from "./progress.model.js";
import { ProgressRepository } from "./progress.repository.js";
import {
  IMarkLessonCompleteInput,
  ITrackExerciseAttemptBatchInput,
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

  async getMyCourseSummary(userId: string, courseId: string) {
    return this.repository.findSummaryByUserAndCourse(userId, courseId);
  }

  async getMyLessonDetail(userId: string, courseId: string, lessonId: string) {
    return this.repository.findLessonDetailByUserAndCourse(
      userId,
      courseId,
      lessonId,
    );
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

  async trackExerciseAttemptBatch(
    userId: string,
    payload: ITrackExerciseAttemptBatchInput,
  ) {
    return this.repository.markExerciseAttemptBatch(
      userId,
      payload.course,
      payload.lesson,
      payload.attempts,
    );
  }

  async markLessonComplete(userId: string, payload: IMarkLessonCompleteInput) {
    return this.repository.markLessonComplete(
      userId,
      payload.course,
      payload.lesson,
      payload.completed ?? true,
    );
  }
}
