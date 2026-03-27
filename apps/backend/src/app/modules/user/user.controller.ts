import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get } from "@/lib/decorator/router.decorator.js";
import {
  requireAuth,
  requireAdmin,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { UserService } from "./user.service.js";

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
}
