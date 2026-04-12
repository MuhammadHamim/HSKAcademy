import { inject, singleton } from "tsyringe";
import type { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import {
  requireAuth,
  type AuthRequest,
} from "@/lib/middlewares/auth.middleware.js";
import { LeaderboardService } from "@/app/modules/leaderboard/leaderboard.service.js";

function parseLevel(raw: string): number {
  const level = Number(raw);
  if (!Number.isFinite(level) || level < 1 || level > 9) {
    throw new Error("Level must be between 1 and 9");
  }

  return Math.trunc(level);
}

@singleton()
@Controller("/api")
export class LeaderboardController {
  constructor(
    @inject(LeaderboardService)
    private readonly leaderboardService: LeaderboardService,
  ) {}

  @Post("/leaderboard/hsk/:level/score", [requireAuth])
  async addScore(req: AuthRequest, res: Response) {
    const level = parseLevel(String(req.params.level));
    const xp = Number(req.body.xp ?? 0);

    if (!Number.isFinite(xp) || xp === 0) {
      throw new Error("xp must be a non-zero number");
    }

    await this.leaderboardService.incrementScore(level, req.user!._id, xp);

    const rank = await this.leaderboardService.getUserRank(
      level,
      req.user!._id,
    );

    sendResponse(res, {
      statusCode: 200,
      data: {
        level,
        userId: req.user!._id,
        rank,
      },
    });
  }

  @Get("/leaderboard/hsk/:level/top")
  async getTop(req: Request, res: Response) {
    const level = parseLevel(String(req.params.level));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 50)));
    const top = await this.leaderboardService.getTop(level, limit);

    sendResponse(res, {
      statusCode: 200,
      data: top,
    });
  }

  @Get("/leaderboard/hsk/:level/rank/:userId")
  async getUserRank(req: Request, res: Response) {
    const level = parseLevel(String(req.params.level));
    const userId = String(req.params.userId);
    const rank = await this.leaderboardService.getUserRank(level, userId);

    sendResponse(res, {
      statusCode: 200,
      data: {
        level,
        userId,
        rank,
      },
    });
  }
}
