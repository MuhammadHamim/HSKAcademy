import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch, Delete } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  requireAuth,
  requireAdmin,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { ReadingService } from "./reading.service.js";
import {
  CreateReadingSchema,
  UpdateReadingSchema,
} from "./reading.validation.js";

@singleton()
@Controller("/api/v1/admin/readings")
export class ReadingController {
  constructor(
    @inject(ReadingService) private readonly readingService: ReadingService,
  ) {}

  @Get("/", [requireAuth, requireAdmin])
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

  @Post("/", [requireAuth, requireAdmin, validateRequest(CreateReadingSchema)])
  async create(req: Request, res: Response) {
    const item = await this.readingService.create(req.body);
    sendResponse(res, { statusCode: 201, data: item });
  }

  @Patch("/:id", [
    requireAuth,
    requireAdmin,
    validateRequest(UpdateReadingSchema),
  ])
  async update(req: Request, res: Response) {
    const item = await this.readingService.update(
      String(req.params.id),
      req.body,
    );
    sendResponse(res, { statusCode: 200, data: item });
  }

  @Delete("/:id", [requireAuth, requireAdmin])
  async remove(req: Request, res: Response) {
    await this.readingService.delete(String(req.params.id));
    sendResponse(res, { statusCode: 200, data: null });
  }
}
