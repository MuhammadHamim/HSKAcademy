import { inject, singleton } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  requireAdmin,
  requireAuth,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { AdminService } from "./admin.service.js";
import { CreateAdminSchema, UpdateAdminSchema } from "./admin.validation.js";

@singleton()
@Controller("/api/v1/admin/admins")
export class AdminController {
  constructor(
    @inject(AdminService) private readonly adminService: AdminService,
  ) {}

  @Get("/", [requireAuth, requireAdmin])
  async list(req: Request, res: Response) {
    const result = await this.adminService.listByQuery(
      req.query as Record<string, unknown>,
    );

    sendResponse(res, {
      statusCode: 200,
      data: result.data.map((item) => this.adminService.toSafeAdmin(item)),
      meta: result.meta,
    });
  }

  @Post("/", [requireAuth, requireAdmin, validateRequest(CreateAdminSchema)])
  async create(req: Request, res: Response) {
    const admin = await this.adminService.createAdmin(req.body);
    sendResponse(res, {
      statusCode: 201,
      message: "Admin created",
      data: this.adminService.toSafeAdmin(admin),
    });
  }

  @Patch("/:id", [
    requireAuth,
    requireAdmin,
    validateRequest(UpdateAdminSchema),
  ])
  async update(req: Request, res: Response) {
    const admin = await this.adminService.updateAdmin(
      String(req.params.id),
      req.body,
    );
    sendResponse(res, {
      statusCode: 200,
      message: "Admin updated",
      data: this.adminService.toSafeAdmin(admin),
    });
  }
}
