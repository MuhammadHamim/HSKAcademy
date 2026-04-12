import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Patch, Post } from "@/lib/decorator/router.decorator.js";
import {
  type AuthRequest,
  requireAdmin,
  requireAuth,
} from "@/lib/middlewares/auth.middleware.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import AppError from "@/lib/errors/AppError.js";
import { FeedbackService } from "./feedback.service.js";
import {
  CreateFeedbackSchema,
  UpdateFeedbackStatusSchema,
} from "./feedback.validation.js";

@singleton()
@Controller("/api/v1")
export class FeedbackController {
  constructor(
    @inject(FeedbackService) private readonly feedbackService: FeedbackService,
  ) {}

  @Post("/feedback", [requireAuth, validateRequest(CreateFeedbackSchema)])
  async submitFeedback(req: AuthRequest, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const created = await this.feedbackService.createFeedback(req.user, req.body);

    sendResponse(res, {
      statusCode: 201,
      message: "Feedback submitted",
      data: created,
    });
  }

  @Get("/admin/feedback", [requireAuth, requireAdmin])
  async listFeedback(req: Request, res: Response) {
    const result = await this.feedbackService.listByQuery(
      req.query as Record<string, unknown>,
    );

    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Patch("/admin/feedback/:id/status", [
    requireAuth,
    requireAdmin,
    validateRequest(UpdateFeedbackStatusSchema),
  ])
  async updateFeedbackStatus(req: Request, res: Response) {
    const updated = await this.feedbackService.updateStatus(
      String(req.params.id),
      req.body,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Feedback status updated",
      data: updated,
    });
  }
}
