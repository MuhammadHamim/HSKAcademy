import { inject, singleton } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Delete, Patch, Post } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  type AuthRequest,
  requireAdmin,
  requireAuth,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { FirebaseAdminAccountService } from "./firebase-admin-account.service.js";
import {
  CreateFirebaseAdminAccountSchema,
  CreateFirebaseLearnerAccountSchema,
  DeleteFirebaseAdminAccountSchema,
  UpdateFirebaseAdminAccountSchema,
} from "./firebase-admin-account.validation.js";

@singleton()
@Controller("/api/v1/admin/firebase-admins")
export class FirebaseAdminAccountController {
  constructor(
    @inject(FirebaseAdminAccountService)
    private readonly firebaseAdminAccountService: FirebaseAdminAccountService,
  ) {}

  @Post("/", [
    requireAuth,
    requireAdmin,
    validateRequest(CreateFirebaseAdminAccountSchema),
  ])
  async create(req: AuthRequest, res: Response) {
    const result = await this.firebaseAdminAccountService.createAdminAccount(
      req.body,
      req.user,
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Firebase admin account created",
      data: result,
    });
  }

  @Post("/learners", [
    requireAuth,
    requireAdmin,
    validateRequest(CreateFirebaseLearnerAccountSchema),
  ])
  async createLearner(req: AuthRequest, res: Response) {
    const result = await this.firebaseAdminAccountService.createLearnerAccount(
      req.body,
      req.user,
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Firebase learner account created",
      data: result,
    });
  }

  @Patch("/:uid", [
    requireAuth,
    requireAdmin,
    validateRequest(UpdateFirebaseAdminAccountSchema),
  ])
  async update(req: Request, res: Response) {
    const result = await this.firebaseAdminAccountService.updateAdminAccount(
      String(req.params.uid),
      req.body,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Firebase admin account updated",
      data: result,
    });
  }

  @Delete("/:uid", [
    requireAuth,
    requireAdmin,
    validateRequest(DeleteFirebaseAdminAccountSchema),
  ])
  async delete(req: AuthRequest, res: Response) {
    const result = await this.firebaseAdminAccountService.deleteAdminAccount(
      String(req.params.uid),
      req.user?._id,
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Firebase admin account deleted",
      data: result,
    });
  }
}
