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
import { ExerciseService } from "./exercise.service.js";
import {
  CreateExerciseSchema,
  ParseRearrangeWordsAutoFillSchema,
  UpdateExerciseSchema,
} from "./exercise.validation.js";

@singleton()
@Controller("/api/v1/admin/exercises")
export class ExerciseController {
  constructor(
    @inject(ExerciseService) private readonly exerciseService: ExerciseService,
  ) {}

  @Get("/", [requireAuth, requireContentManager])
  async list(req: Request, res: Response) {
    const result = await this.exerciseService.listByQuery(
      req.query as Record<string, unknown>,
    );
    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Get("/types", [requireAuth, requireContentManager])
  async listTypes(_req: Request, res: Response) {
    sendResponse(res, {
      statusCode: 200,
      data: this.exerciseService.getTypeOptions(),
    });
  }

  @Post("/rearrange-words/auto-fill", [
    requireAuth,
    requireContentManager,
    validateRequest(ParseRearrangeWordsAutoFillSchema),
  ])
  async parseRearrangeWordsAutoFill(req: Request, res: Response) {
    const result = this.exerciseService.parseRearrangeWordsAutoFill(
      String(req.body.input ?? ""),
    );
    sendResponse(res, {
      statusCode: 200,
      data: result,
    });
  }

  @Post("/", [requireAuth, requireContentManager, validateRequest(CreateExerciseSchema)])
  async create(req: Request, res: Response) {
    const item = await this.exerciseService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 201, data: item });
  }

  @Patch("/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateExerciseSchema),
  ])
  async update(req: Request, res: Response) {
    const item = await this.exerciseService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: item });
  }

  @Delete("/:id", [requireAuth, requireContentManager])
  async remove(req: Request, res: Response) {
    await this.exerciseService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, { statusCode: 200, data: null });
  }
}
