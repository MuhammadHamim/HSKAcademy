import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch, Delete } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  requireAuth,
  requireContentManager,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { sendEtagResponse } from "@/lib/utils/sendEtagResponse.js";
import {
  invalidatePublicContentCache,
  readThroughPublicContentCache,
} from "@/lib/publicContentCache.js";
import { StoryChapterService } from "./story-chapter.service.js";
import {
  CreateStoryChapterSchema,
  GenerateChapterAudioSchema,
  UpdateStoryChapterSchema,
} from "./story-chapter.validation.js";

@singleton()
@Controller("/api/v1")
export class StoryChapterController {
  constructor(
    @inject(StoryChapterService)
    private readonly chapterService: StoryChapterService,
  ) {}

  // ─── Public / Auth endpoints ──────────────────────────────────

  @Get("/stories/:storyId/chapters")
  async listChapters(req: Request, res: Response) {
    const storyId = String(req.params.storyId);
    const chapters = await readThroughPublicContentCache(
      `story:${storyId}:chapters`,
      () => this.chapterService.listByStory(storyId, true),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: chapters,
    });
  }

  @Get("/stories/:storyId/chapters/:chapterNumber")
  async getChapter(req: Request, res: Response) {
    const storyId = String(req.params.storyId);
    const chapterNumber = parseInt(String(req.params.chapterNumber), 10);

    if (!Number.isFinite(chapterNumber) || chapterNumber < 1) {
      sendResponse(res, {
        statusCode: 400,
        message: "Invalid chapter number",
        data: null,
      });
      return;
    }

    const chapter = await readThroughPublicContentCache(
      `story:${storyId}:chapter:${chapterNumber}`,
      () => this.chapterService.getByStoryAndChapter(storyId, chapterNumber),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: chapter,
    });
  }

  @Get("/stories/:storyId/chapters/:chapterNumber/adjacent", [requireAuth])
  async getAdjacentChapters(req: Request, res: Response) {
    const storyId = String(req.params.storyId);
    const chapterNumber = parseInt(String(req.params.chapterNumber), 10);

    const adjacent = await this.chapterService.getAdjacentChapters(
      storyId,
      chapterNumber,
    );

    sendResponse(res, { statusCode: 200, data: adjacent });
  }

  // ─── Admin endpoints ──────────────────────────────────────────

  @Get("/admin/story-chapters", [requireAuth, requireContentManager])
  async adminListChapters(req: Request, res: Response) {
    const result = await this.chapterService.listByQuery(
      req.query as Record<string, unknown>,
    );
    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Post("/admin/story-chapters", [
    requireAuth,
    requireContentManager,
    validateRequest(CreateStoryChapterSchema),
  ])
  async createChapter(req: Request, res: Response) {
    const chapter = await this.chapterService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 201,
      message: "Chapter created",
      data: chapter,
    });
  }

  @Patch("/admin/story-chapters/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateStoryChapterSchema),
  ])
  async updateChapter(req: Request, res: Response) {
    const chapter = await this.chapterService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Chapter updated",
      data: chapter,
    });
  }

  @Patch("/admin/story-chapters/:id/publish", [
    requireAuth,
    requireContentManager,
  ])
  async togglePublish(req: Request, res: Response) {
    const chapter = await this.chapterService.togglePublish(
      String(req.params.id),
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Publish status toggled",
      data: chapter,
    });
  }

  @Post("/admin/story-chapters/:id/process-text", [
    requireAuth,
    requireContentManager,
  ])
  async processText(req: Request, res: Response) {
    const chapter = await this.chapterService.processText(
      String(req.params.id),
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Text processed successfully",
      data: chapter,
    });
  }

  @Post("/admin/story-chapters/:id/generate-audio", [
    requireAuth,
    requireContentManager,
    validateRequest(GenerateChapterAudioSchema),
  ])
  async generateAudio(req: Request, res: Response) {
    const chapter = await this.chapterService.generateAudio(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Audio generated successfully",
      data: chapter,
    });
  }

  @Delete("/admin/story-chapters/:id", [requireAuth, requireContentManager])
  async deleteChapter(req: Request, res: Response) {
    await this.chapterService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Chapter deleted",
      data: null,
    });
  }
}
