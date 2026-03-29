import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch } from "@/lib/decorator/router.decorator.js";
import {
  requireAuth,
  requireAdmin,
} from "@/lib/middlewares/auth.middleware.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { UserService } from "./user.service.js";
import { CreateLearnerSchema, UpdateLearnerSchema } from "./user.validation.js";

@singleton()
@Controller("/api/v1/users")
export class UserController {
  constructor(@inject(UserService) private readonly userService: UserService) {}

  @Get("/", [requireAuth, requireAdmin])
  async listUsers(req: Request, res: Response) {
    const result = await this.userService.listByQuery(
      req.query as Record<string, unknown>,
    );

    const safeUsers = result.data.map((user) =>
      this.userService.toSafeUser(user),
    );

    sendResponse(res, { statusCode: 200, data: safeUsers, meta: result.meta });
  }

  @Post("/", [requireAuth, requireAdmin, validateRequest(CreateLearnerSchema)])
  async createLearner(req: Request, res: Response) {
    const user = await this.userService.createLearner(req.body);

    sendResponse(res, {
      statusCode: 201,
      message: "Learner created",
      data: this.userService.toSafeUser(user),
    });
  }

  @Patch("/:id", [
    requireAuth,
    requireAdmin,
    validateRequest(UpdateLearnerSchema),
  ])
  async updateLearner(req: Request, res: Response) {
    const user = await this.userService.updateLearner(
      String(req.params.id),
      req.body,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Learner updated",
      data: this.userService.toSafeUser(user),
    });
  }
}
