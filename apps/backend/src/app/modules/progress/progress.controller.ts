import { singleton, inject } from "tsyringe";
import { Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import { requireAuth, AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { ProgressService } from "./progress.service.js";
import {
  GetMyProgressQuerySchema,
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
}
