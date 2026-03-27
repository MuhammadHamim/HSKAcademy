import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Post, Get } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import { authLimiter } from "@/lib/middlewares/rateLimiter.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { AuthService } from "./auth.service.js";
import {
  AdminLoginSchema,
  LearnerLoginSchema,
  LoginSchema,
} from "./auth.validation.js";
import { requireAuth, AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import { ILoginInput } from "./auth.interface.js";

@singleton()
@Controller("/api/v1/auth")
export class AuthController {
  constructor(@inject(AuthService) private readonly authService: AuthService) {}

  @Post("/login", [authLimiter, validateRequest(LoginSchema)])
  async login(req: Request, res: Response) {
    const payload = req.body as ILoginInput;
    const result = await this.authService.login(payload);

    // Set refresh token as httpOnly cookie
    res.cookie("refreshToken", result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    sendResponse(res, {
      statusCode: 200,
      message: "Login successful",
      data: { accessToken: result.accessToken, user: result.user },
    });
  }

  @Post("/admin/login", [authLimiter, validateRequest(AdminLoginSchema)])
  async adminLogin(req: Request, res: Response) {
    const payload = req.body as ILoginInput;
    const result = await this.authService.loginAdmin(payload);

    res.cookie("refreshToken", result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    sendResponse(res, {
      statusCode: 200,
      message: "Admin login successful",
      data: { accessToken: result.accessToken, user: result.user },
    });
  }

  @Post("/learner/login", [authLimiter, validateRequest(LearnerLoginSchema)])
  async learnerLogin(req: Request, res: Response) {
    const payload = req.body as ILoginInput;
    const result = await this.authService.loginLearner(payload);

    res.cookie("refreshToken", result.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    sendResponse(res, {
      statusCode: 200,
      message: "Learner login successful",
      data: { accessToken: result.accessToken, user: result.user },
    });
  }

  @Post("/refresh")
  async refresh(req: Request, res: Response) {
    const refreshToken = req.cookies?.refreshToken as string | undefined;
    if (!refreshToken) {
      res
        .status(401)
        .json({ success: false, message: "Refresh token required" });
      return;
    }
    const result = await this.authService.refresh(refreshToken);
    sendResponse(res, { statusCode: 200, data: result });
  }

  @Post("/logout", [requireAuth])
  async logout(_req: AuthRequest, res: Response) {
    res.clearCookie("refreshToken");
    sendResponse(res, { statusCode: 200, message: "Logged out", data: null });
  }

  @Get("/me", [requireAuth])
  async me(req: AuthRequest, res: Response) {
    sendResponse(res, { statusCode: 200, data: req.user });
  }
}
