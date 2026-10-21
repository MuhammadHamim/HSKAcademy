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
import { invalidatePublicContentCache } from "@/lib/publicContentCache.js";
import { VocabularyService } from "./vocabulary.service.js";
import {
  CreateVocabularySchema,
  GenerateVocabularyLessonAudioSchema,
  UpdateVocabularySchema,
  VocabularyLessonAudioJobParamsSchema,
} from "./vocabulary.validation.js";

@singleton()
@Controller("/api/v1/admin/vocabulary")
export class VocabularyController {
  constructor(
    @inject(VocabularyService)
    private readonly vocabularyService: VocabularyService,
  ) {}

  @Get("/", [requireAuth, requireContentManager])
  async list(req: Request, res: Response) {
    const result = await this.vocabularyService.listByQuery(
      req.query as Record<string, unknown>,
    );
    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Post("/generate-audio", [
    requireAuth,
    requireContentManager,
    validateRequest(GenerateVocabularyLessonAudioSchema),
  ])
  async generateLessonAudio(req: Request, res: Response) {
    const result = await this.vocabularyService.generateLessonAudio(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Vocabulary lesson audio generation completed",
      data: result,
    });
  }

  @Post("/generate-audio/job", [
    requireAuth,
    requireContentManager,
    validateRequest(GenerateVocabularyLessonAudioSchema),
  ])
  async startGenerateLessonAudioJob(req: Request, res: Response) {
    const job = this.vocabularyService.startLessonAudioJob(req.body);
    sendResponse(res, {
      statusCode: 202,
      message: "Vocabulary lesson audio generation job started",
      data: job,
    });
  }

  @Get("/generate-audio/job/:jobId", [
    requireAuth,
    requireContentManager,
    validateRequest(VocabularyLessonAudioJobParamsSchema),
  ])
  async getGenerateLessonAudioJob(req: Request, res: Response) {
    const job = this.vocabularyService.getLessonAudioJob(
      String(req.params.jobId),
    );
    sendResponse(res, {
      statusCode: 200,
      data: job,
    });
  }

  @Post("/generate-audio/job/:jobId/retry-failed", [
    requireAuth,
    requireContentManager,
    validateRequest(VocabularyLessonAudioJobParamsSchema),
  ])
  async retryFailedGenerateLessonAudioJob(req: Request, res: Response) {
    const job = this.vocabularyService.retryFailedLessonAudioJob(
      String(req.params.jobId),
    );
    sendResponse(res, {
      statusCode: 202,
      message: "Vocabulary lesson audio generation retry started",
      data: job,
    });
  }

  @Post("/", [
    requireAuth,
    requireContentManager,
    validateRequest(CreateVocabularySchema),
  ])
  async create(req: Request, res: Response) {
    const item = await this.vocabularyService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 201, data: item });
  }

  @Patch("/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateVocabularySchema),
  ])
  async update(req: Request, res: Response) {
    const item = await this.vocabularyService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: item });
  }

  @Delete("/:id", [requireAuth, requireContentManager])
  async remove(req: Request, res: Response) {
    await this.vocabularyService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: null });
  }
}
