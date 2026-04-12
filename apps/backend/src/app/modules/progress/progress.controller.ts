import { singleton, inject } from "tsyringe";
import { Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import { requireAuth, AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { ProgressService } from "./progress.service.js";
import { invalidateUserProgressKeys } from "@/lib/redis/redis.invalidation.js";
import {
  GetLessonProgressDetailQuerySchema,
  GetMyProgressQuerySchema,
  GetMyProgressSummaryQuerySchema,
  MarkLessonCompleteSchema,
  TrackExerciseAttemptBatchSchema,
  TrackExerciseAttemptSchema,
  TrackLessonTabProgressSchema,
} from "./progress.validation.js";

@singleton()
@Controller("/api/v1/progress")
export class ProgressController {
  constructor(
    @inject(ProgressService) private readonly progressService: ProgressService,
  ) {}

  @Get("/me", [requireAuth, validateRequest(GetMyProgressQuerySchema)])
  async getProgress(req: AuthRequest, res: Response) {
    const courseId =
      typeof req.query.course === "string" ? req.query.course : undefined;

    const data = await this.progressService.getMyProgress(
      req.user!._id,
      courseId,
    );

    sendResponse(res, { statusCode: 200, data });
  }

  @Get("/summary", [
    requireAuth,
    validateRequest(GetMyProgressSummaryQuerySchema),
  ])
  async getProgressSummary(req: AuthRequest, res: Response) {
    const courseId = String(req.query.course);
    const data = await this.progressService.getMyCourseSummary(
      req.user!._id,
      courseId,
    );

    sendResponse(res, { statusCode: 200, data });
  }

  @Get("/lesson", [
    requireAuth,
    validateRequest(GetLessonProgressDetailQuerySchema),
  ])
  async getLessonProgressDetail(req: AuthRequest, res: Response) {
    const courseId = String(req.query.course);
    const lessonId = String(req.query.lesson);
    const data = await this.progressService.getMyLessonDetail(
      req.user!._id,
      courseId,
      lessonId,
    );

    sendResponse(res, { statusCode: 200, data });
  }

  @Post("/lesson-tab", [
    requireAuth,
    validateRequest(TrackLessonTabProgressSchema),
  ])
  async trackLessonTab(req: AuthRequest, res: Response) {
    const progress = await this.progressService.trackLessonTab(req.user!._id, {
      course: String(req.body.course),
      lesson: String(req.body.lesson),
      tab: String(req.body.tab),
      completed:
        typeof req.body.completed === "boolean" ? req.body.completed : true,
    });

    sendResponse(res, {
      statusCode: 200,
      message: "Progress updated",
      data: progress,
    });
  }

  @Post("/exercise-attempt", [
    requireAuth,
    validateRequest(TrackExerciseAttemptSchema),
  ])
  async trackExerciseAttempt(req: AuthRequest, res: Response) {
    const progress = await this.progressService.trackExerciseAttempt(
      req.user!._id,
      {
        course: String(req.body.course),
        lesson: String(req.body.lesson),
        exercise: String(req.body.exercise),
        section: String(req.body.section),
        correct: req.body.correct as boolean,
      },
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Exercise attempt tracked",
      data: progress,
    });
  }

  @Post("/exercise-attempts/batch", [
    requireAuth,
    validateRequest(TrackExerciseAttemptBatchSchema),
  ])
  async trackExerciseAttemptsBatch(req: AuthRequest, res: Response) {
    const progress = await this.progressService.trackExerciseAttemptBatch(
      req.user!._id,
      {
        course: String(req.body.course),
        lesson: String(req.body.lesson),
        attempts: (req.body.attempts as Array<Record<string, unknown>>).map(
          (attempt) => ({
            exercise: String(attempt.exercise),
            section: String(attempt.section),
            attempts: Number(attempt.attempts),
            correctAttempts: Number(attempt.correctAttempts),
            lastResult: Boolean(attempt.lastResult),
            lastSubmittedAt:
              typeof attempt.lastSubmittedAt === "string"
                ? attempt.lastSubmittedAt
                : undefined,
          }),
        ),
      },
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Exercise attempts tracked",
      data: progress,
    });
  }

  @Post("/lesson-complete", [
    requireAuth,
    validateRequest(MarkLessonCompleteSchema),
  ])
  async markLessonComplete(req: AuthRequest, res: Response) {
    const progress = await this.progressService.markLessonComplete(
      req.user!._id,
      {
        course: String(req.body.course),
        lesson: String(req.body.lesson),
        completed:
          typeof req.body.completed === "boolean" ? req.body.completed : true,
      },
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Lesson completion updated",
      data: progress,
    });
  }

  @Post("/reset-cache", [requireAuth])
  async resetUserProgressCache(req: AuthRequest, res: Response) {
    const deletedKeys = await invalidateUserProgressKeys(req.user!._id);

    sendResponse(res, {
      statusCode: 200,
      message: "User progress cache invalidated",
      data: {
        deletedKeys,
      },
    });
  }
}
