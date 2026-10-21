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
import { GrammarService } from "./grammar.service.js";
import {
  CreateGrammarSchema,
  GenerateGrammarLessonAudioSchema,
  GrammarLessonAudioJobParamsSchema,
  UpdateGrammarSchema,
} from "./grammar.validation.js";

@singleton()
@Controller("/api/v1/admin/grammar")
export class GrammarController {
  constructor(
    @inject(GrammarService) private readonly grammarService: GrammarService,
  ) {}

  @Get("/", [requireAuth, requireContentManager])
  async list(req: Request, res: Response) {
    const result = await this.grammarService.listByQuery(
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
    validateRequest(GenerateGrammarLessonAudioSchema),
  ])
  async generateLessonExampleAudio(req: Request, res: Response) {
    const result = await this.grammarService.generateLessonExampleAudio(
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Grammar lesson example audio generation completed",
      data: result,
    });
  }

  @Post("/generate-audio/job", [
    requireAuth,
    requireContentManager,
    validateRequest(GenerateGrammarLessonAudioSchema),
  ])
  async startGenerateLessonExampleAudioJob(req: Request, res: Response) {
    const job = this.grammarService.startLessonAudioJob(req.body);
    sendResponse(res, {
      statusCode: 202,
      message: "Grammar lesson example audio generation job started",
      data: job,
    });
  }

  @Get("/generate-audio/job/:jobId", [
    requireAuth,
    requireContentManager,
    validateRequest(GrammarLessonAudioJobParamsSchema),
  ])
  async getGenerateLessonExampleAudioJob(req: Request, res: Response) {
    const job = this.grammarService.getLessonAudioJob(String(req.params.jobId));
    sendResponse(res, {
      statusCode: 200,
      data: job,
    });
  }

  @Post("/generate-audio/job/:jobId/retry-failed", [
    requireAuth,
    requireContentManager,
    validateRequest(GrammarLessonAudioJobParamsSchema),
  ])
  async retryFailedGenerateLessonExampleAudioJob(req: Request, res: Response) {
    const job = this.grammarService.retryFailedLessonAudioJob(
      String(req.params.jobId),
    );
    sendResponse(res, {
      statusCode: 202,
      message: "Grammar lesson example audio generation retry started",
      data: job,
    });
  }

  @Post("/", [requireAuth, requireContentManager, validateRequest(CreateGrammarSchema)])
  async create(req: Request, res: Response) {
    const item = await this.grammarService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 201, data: item });
  }

  @Patch("/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateGrammarSchema),
  ])
  async update(req: Request, res: Response) {
    const item = await this.grammarService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: item });
  }

  @Delete("/:id", [requireAuth, requireContentManager])
  async remove(req: Request, res: Response) {
    await this.grammarService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: null });
  }
}
