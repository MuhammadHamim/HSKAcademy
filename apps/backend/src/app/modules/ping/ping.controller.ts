import { inject, singleton } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get } from "@/lib/decorator/router.decorator.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { isDbConnected } from "@/lib/db.js";
import { configValidation } from "@/app/config/index.js";
import { DictionaryService } from "@/app/modules/dictionary/dictionary.service.js";
import { getLearnerReadLatencySnapshot } from "@/lib/middlewares/learnerReadLatencyMetrics.js";
import { getPublicContentCacheStats } from "@/lib/publicContentCache.js";
import { IHealthStatus } from "./ping.interface.js";

@singleton()
@Controller("/api/v1/ping")
export class PingController {
  constructor(
    @inject(DictionaryService)
    private readonly dictionaryService: DictionaryService,
  ) {}

  @Get("/health")
  health(_req: Request, res: Response) {
    const data: IHealthStatus = {
      uptime: process.uptime(),
      db: isDbConnected() ? "connected" : "disconnected",
      config: configValidation.isValid ? "valid" : "invalid",
      configIssues: configValidation.issues.map((issue) => issue.path),
      timestamp: new Date().toISOString(),
    };

    sendResponse(res, {
      statusCode: 200,
      message: "HSKAcademy API is healthy",
      data,
    });
  }

  @Get("/warm")
  async warm(_req: Request, res: Response) {
    const data = await this.dictionaryService.warmup();

    sendResponse(res, {
      statusCode: 200,
      message: "Dictionary warmup complete",
      data,
    });
  }

  @Get("/latency")
  latency(_req: Request, res: Response) {
    sendResponse(res, {
      statusCode: 200,
      message: "Learner read latency snapshot",
      data: getLearnerReadLatencySnapshot(),
    });
  }

  @Get("/cache")
  cache(_req: Request, res: Response) {
    sendResponse(res, {
      statusCode: 200,
      message: "Public content cache stats",
      data: getPublicContentCacheStats(),
    });
  }
}
