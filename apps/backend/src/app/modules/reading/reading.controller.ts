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
import { ReadingService } from "./reading.service.js";
import {
  CreateReadingSchema,
  GenerateReadingLessonAudioSchema,
  ReadingLessonAudioJobParamsSchema,
  UpdateReadingSchema,
} from "./reading.validation.js";

@singleton()
@Controller("/api/v1/admin/readings")
export class ReadingController {
  constructor(
    @inject(ReadingService) private readonly readingService: ReadingService,
  ) {}

  @Get("/", [requireAuth, requireContentManager])
  async list(req: Request, res: Response) {
    const result = await this.readingService.listByQuery(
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
    validateRequest(GenerateReadingLessonAudioSchema),
  ])
  async generateLessonLineAudio(req: Request, res: Response) {
    const result = await this.readingService.generateLessonLineAudio(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Reading lesson line audio generation completed",
      data: result,
    });
  }

  @Post("/generate-audio/job", [
    requireAuth,
    requireContentManager,
    validateRequest(GenerateReadingLessonAudioSchema),
  ])
  async startGenerateLessonLineAudioJob(req: Request, res: Response) {
    const job = this.readingService.startLessonAudioJob(req.body);
    sendResponse(res, {
      statusCode: 202,
      message: "Reading lesson line audio generation job started",
      data: job,
    });
  }

  @Get("/generate-audio/job/:jobId", [
    requireAuth,
    requireContentManager,
    validateRequest(ReadingLessonAudioJobParamsSchema),
  ])
  async getGenerateLessonLineAudioJob(req: Request, res: Response) {
    const job = this.readingService.getLessonAudioJob(String(req.params.jobId));
    sendResponse(res, {
      statusCode: 200,
      data: job,
    });
  }

  @Post("/generate-audio/job/:jobId/retry-failed", [
    requireAuth,
    requireContentManager,
    validateRequest(ReadingLessonAudioJobParamsSchema),
  ])
  async retryFailedGenerateLessonLineAudioJob(req: Request, res: Response) {
    const job = this.readingService.retryFailedLessonAudioJob(
      String(req.params.jobId),
    );
    sendResponse(res, {
      statusCode: 202,
      message: "Reading lesson line audio generation retry started",
      data: job,
    });
  }

  @Post("/", [requireAuth, requireContentManager, validateRequest(CreateReadingSchema)])
  async create(req: Request, res: Response) {
    const item = await this.readingService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 201, data: item });
  }

  @Patch("/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateReadingSchema),
  ])
  async update(req: Request, res: Response) {
    const item = await this.readingService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: item });
  }

  @Delete("/:id", [requireAuth, requireContentManager])
  async remove(req: Request, res: Response) {
    await this.readingService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: null });
  }
}
