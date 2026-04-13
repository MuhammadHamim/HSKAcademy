import type { Request, Response } from "express";
import { inject, singleton } from "tsyringe";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import {
  requireAdmin,
  requireAuth,
} from "@/lib/middlewares/auth.middleware.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { DictionaryService } from "./dictionary.service.js";
import {
  DictionaryPreloadQuerySchema,
  DictionaryPreloadSchema,
  DictionarySearchQuerySchema,
  DictionarySearchSchema,
} from "./dictionary.validation.js";

@singleton()
@Controller("/api/v1")
export class DictionaryController {
  constructor(
    @inject(DictionaryService)
    private readonly dictionaryService: DictionaryService,
  ) {}

  @Get("/dictionary/search", [validateRequest(DictionarySearchSchema)])
  async search(req: Request, res: Response) {
    const query = DictionarySearchQuerySchema.parse(req.query);
    const data = await this.dictionaryService.search(query);

    sendResponse(res, {
      statusCode: 200,
      data,
    });
  }

  @Get("/dictionary/preload", [validateRequest(DictionaryPreloadSchema)])
  async preload(req: Request, res: Response) {
    const query = DictionaryPreloadQuerySchema.parse(req.query);
    const data = await this.dictionaryService.preload(query);

    sendResponse(res, {
      statusCode: 200,
      data,
    });
  }

  @Post("/admin/dictionary/reindex", [requireAuth, requireAdmin])
  async reindex(_req: Request, res: Response) {
    const data = await this.dictionaryService.reindex(true);

    sendResponse(res, {
      statusCode: 200,
      message: "Dictionary index rebuilt",
      data,
    });
  }
}
