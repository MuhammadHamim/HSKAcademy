import { inject, singleton } from "tsyringe";
import type { Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Post } from "@/lib/decorator/router.decorator.js";
import { requireAuth, type AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import { rateLimiter } from "@/lib/middlewares/redisRateLimiter.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { ProgressService } from "@/app/modules/progress/progress.service.js";
import { ProgressRealtimeService } from "@/app/modules/progress/progress-realtime.service.js";
import logger from "@/lib/logger.js";
import { LeaderboardService } from "@/app/modules/leaderboard/leaderboard.service.js";

const quizSubmitLimiter = rateLimiter({
  namespace: "quiz-submit",
  limit: 60,
  windowSec: 60,
  keyFn: (req) => String((req as AuthRequest).user?._id ?? "guest"),
});

@singleton()
@Controller("/api")
export class QuizController {
  constructor(
    @inject(ProgressService)
    private readonly progressService: ProgressService,
    @inject(ProgressRealtimeService)
    private readonly progressRealtimeService: ProgressRealtimeService,
    @inject(LeaderboardService)
    private readonly leaderboardService: LeaderboardService,
  ) {}

  @Post("/quiz/submit", [requireAuth, quizSubmitLimiter])
  async submitQuizAnswer(req: AuthRequest, res: Response) {
    const payload = {
      course: String(req.body.course),
      lesson: String(req.body.lesson),
      exercise: String(req.body.exercise),
      section: String(req.body.section ?? "quiz"),
      correct: Boolean(req.body.correct),
    };
    const level =
      typeof req.body.level === "number" && Number.isFinite(req.body.level)
        ? Math.max(1, Math.min(9, Math.trunc(req.body.level)))
        : undefined;

    const realtime = await this.progressRealtimeService.writeThrough({
      userId: req.user!._id,
      xp: payload.correct ? 10 : 1,
      quizzesDone: 1,
      activeDate: new Date().toISOString(),
    });

    void this.progressService
      .trackExerciseAttempt(req.user!._id, payload)
      .catch((error) => {
        logger.warn({ error, userId: req.user?._id }, "Async Mongo progress persistence failed");
      });

    if (level) {
      void this.leaderboardService
        .incrementScore(level, req.user!._id, payload.correct ? 10 : 1)
        .catch((error) => {
          logger.warn(
            { error, userId: req.user?._id, level },
            "Failed to update leaderboard score",
          );
        });
    }

    sendResponse(res, {
      statusCode: 200,
      data: {
        realtime,
      },
    });
  }

  @Post("/flashcards/swipe", [requireAuth])
  async swipeFlashcard(req: AuthRequest, res: Response) {
    const mastered = Boolean(req.body.mastered);

    const realtime = await this.progressRealtimeService.writeThrough({
      userId: req.user!._id,
      xp: mastered ? 3 : 1,
      wordsLearned: mastered ? 1 : 0,
      activeDate: new Date().toISOString(),
    });

    sendResponse(res, {
      statusCode: 200,
      data: {
        realtime,
      },
    });
  }
}
