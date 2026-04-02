import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Post, Get } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import { authLimiter } from "@/lib/middlewares/rateLimiter.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { AuthService } from "./auth.service.js";
import config from "@/app/config/index.js";
import {
  AdminLoginSchema,
  ForgotPasswordSchema,
  LearnerLoginSchema,
  LoginSchema,
  RegisterSchema,
  ResetPasswordSchema,
} from "./auth.validation.js";
import { requireAuth, AuthRequest } from "@/lib/middlewares/auth.middleware.js";
import {
  IForgotPasswordInput,
  ILoginInput,
  IRegisterLearnerInput,
  IResetPasswordInput,
} from "./auth.interface.js";

const DEFAULT_REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function resolveRefreshCookieMaxAgeMs(): number {
  const refreshExpiresIn = String(config.jwt.refreshExpiresIn).trim();
  if (!refreshExpiresIn) {
    return DEFAULT_REFRESH_COOKIE_MAX_AGE_MS;
  }

  const asNumber = Number(refreshExpiresIn);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    // jsonwebtoken treats numeric expiresIn as seconds.
    return Math.floor(asNumber * 1000);
  }

  const match = /^([0-9]+)\s*(ms|s|m|h|d|w)$/i.exec(refreshExpiresIn);
  if (!match) {
    return DEFAULT_REFRESH_COOKIE_MAX_AGE_MS;
  }

  const [, amountRaw, unitRaw] = match;
  const amount = Number(amountRaw);
  if (!Number.isFinite(amount) || amount <= 0) {
    return DEFAULT_REFRESH_COOKIE_MAX_AGE_MS;
  }

  const unit = unitRaw.toLowerCase();
  const multipliers: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
  };

  const multiplier = multipliers[unit];
  if (!multiplier) {
    return DEFAULT_REFRESH_COOKIE_MAX_AGE_MS;
  }

  return amount * multiplier;
}

function buildRefreshCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: resolveRefreshCookieMaxAgeMs(),
  } as const;
}

function buildRefreshCookieClearOptions() {
  const isProduction = process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  } as const;
}

@singleton()
@Controller("/api/v1/auth")
export class AuthController {
  constructor(@inject(AuthService) private readonly authService: AuthService) {}

  @Post("/login", [authLimiter, validateRequest(LoginSchema)])
  async login(req: Request, res: Response) {
    const payload = req.body as ILoginInput;
    const result = await this.authService.login(payload);

    // Use cross-origin-safe settings in production so refresh requests carry the cookie.
    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(),
    );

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

    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(),
    );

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

    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(),
    );

    sendResponse(res, {
      statusCode: 200,
      message: "Learner login successful",
      data: { accessToken: result.accessToken, user: result.user },
    });
  }

  @Post("/register", [authLimiter, validateRequest(RegisterSchema)])
  async register(req: Request, res: Response) {
    const payload = req.body as IRegisterLearnerInput;
    const result = await this.authService.registerLearner(payload);

    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(),
    );

    sendResponse(res, {
      statusCode: 201,
      message: "Registration successful",
      data: { accessToken: result.accessToken, user: result.user },
    });
  }

  @Post("/forgot-password", [
    authLimiter,
    validateRequest(ForgotPasswordSchema),
  ])
  async forgotPassword(req: Request, res: Response) {
    const payload = req.body as IForgotPasswordInput;
    const data = await this.authService.forgotPassword(payload);

    sendResponse(res, {
      statusCode: 200,
      message: "If the email exists, a reset link has been issued",
      data,
    });
  }

  @Post("/reset-password", [authLimiter, validateRequest(ResetPasswordSchema)])
  async resetPassword(req: Request, res: Response) {
    const payload = req.body as IResetPasswordInput;
    await this.authService.resetPassword(payload);

    sendResponse(res, {
      statusCode: 200,
      message: "Password reset successful",
      data: null,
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

    // Rotate refresh token cookie on every refresh to keep active sessions alive.
    res.cookie(
      "refreshToken",
      result.refreshToken,
      buildRefreshCookieOptions(),
    );

    sendResponse(res, {
      statusCode: 200,
      data: { accessToken: result.accessToken },
    });
  }

  @Post("/logout", [requireAuth])
  async logout(_req: AuthRequest, res: Response) {
    res.clearCookie("refreshToken", buildRefreshCookieClearOptions());
    sendResponse(res, { statusCode: 200, message: "Logged out", data: null });
  }

  @Get("/me", [requireAuth])
  async me(req: AuthRequest, res: Response) {
    const account = req.user!;

    sendResponse(res, {
      statusCode: 200,
      data: {
        _id: account._id,
        email: account.email,
        name: account.name,
        role: account.role,
        status: account.status,
      },
    });
  }
}
