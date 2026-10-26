import { inject, singleton } from "tsyringe";
import { Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  type AuthRequest,
  requireAdmin,
  requireAuth,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { ActivityService } from "./activity.service.js";
import {
  ActivitySessionBodySchema,
  ActivitySessionParamsSchema,
  AdminActivityQuerySchema,
  AdminActivityUserParamsSchema,
  StartActivitySchema,
} from "./activity.validation.js";

@singleton()
@Controller("/api/v1/activity")
export class ActivityController {
  constructor(
    @inject(ActivityService) private readonly activityService: ActivityService,
  ) {}

  @Post("/sessions", [requireAuth, validateRequest(StartActivitySchema)])
  async start(req: AuthRequest, res: Response) {
    const session = await this.activityService.start(req.user!, req.body);
    sendResponse(res, {
      statusCode: 201,
      data: { sessionId: session.sessionId },
    });
  }

  @Post("/sessions/:sessionId/heartbeat", [
    requireAuth,
    validateRequest(ActivitySessionParamsSchema),
    validateRequest(ActivitySessionBodySchema),
  ])
  async heartbeat(req: AuthRequest, res: Response) {
    const session = await this.activityService.update(req.user!._id, {
      ...req.body,
      sessionId: String(req.params.sessionId),
    });
    sendResponse(res, {
      statusCode: session ? 200 : 404,
      data: { sessionId: String(req.params.sessionId) },
    });
  }

  @Post("/sessions/:sessionId/end", [
    requireAuth,
    validateRequest(ActivitySessionParamsSchema),
    validateRequest(ActivitySessionBodySchema),
  ])
  async end(req: AuthRequest, res: Response) {
    const session = await this.activityService.update(
      req.user!._id,
      { ...req.body, sessionId: String(req.params.sessionId) },
      true,
    );
    sendResponse(res, {
      statusCode: session ? 200 : 404,
      data: { sessionId: String(req.params.sessionId) },
    });
  }
}

@singleton()
@Controller("/api/v1/admin/activity")
export class AdminActivityController {
  constructor(
    @inject(ActivityService) private readonly activityService: ActivityService,
  ) {}

  @Get("/", [
    requireAuth,
    requireAdmin,
    validateRequest(AdminActivityQuerySchema),
  ])
  async list(req: AuthRequest, res: Response) {
    const result = await this.activityService.list(req.query);
    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Get("/:userId", [
    requireAuth,
    requireAdmin,
    validateRequest(AdminActivityUserParamsSchema),
    validateRequest(AdminActivityQuerySchema),
  ])
  async listUser(req: AuthRequest, res: Response) {
    const data = await this.activityService.listUser(
      String(req.params.userId),
      req.query,
    );
    sendResponse(res, { statusCode: 200, data });
  }
}
