import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import { requireAuth, type AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { StoryProgressService } from "./story-progress.service.js";

@singleton()
@Controller("/api/v1/story-progress")
export class StoryProgressController {
  constructor(
    @inject(StoryProgressService)
    private readonly progressService: StoryProgressService,
  ) {}

  @Get("/", [requireAuth])
  async getAllProgress(req: AuthRequest, res: Response) {
    const userId = req.user!._id;
    const progress = await this.progressService.getAllUserProgress(userId);
    sendResponse(res, { statusCode: 200, data: progress });
  }

  @Get("/:storyId", [requireAuth])
  async getProgress(req: AuthRequest, res: Response) {
    const userId = req.user!._id;
    const storyId = String(req.params.storyId);
    const progress = await this.progressService.getUserProgress(userId, storyId);
    sendResponse(res, { statusCode: 200, data: progress ?? null });
  }

  @Post("/:storyId", [requireAuth])
  async upsertProgress(req: AuthRequest, res: Response) {
    const userId = req.user!._id;
    const storyId = String(req.params.storyId);
    const { chapterNumber, scrollProgress, additionalTimeMs, markCompleted } =
      req.body as {
        chapterNumber?: number;
        scrollProgress?: number;
        additionalTimeMs?: number;
        markCompleted?: boolean;
      };

    const result = await this.progressService.upsertProgress(userId, {
      storyId,
      chapterNumber,
      scrollProgress,
      additionalTimeMs,
      markCompleted,
    });

    sendResponse(res, {
      statusCode: 200,
      message: "Progress saved",
      data: result,
    });
  }
}
