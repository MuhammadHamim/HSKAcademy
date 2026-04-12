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
  TAuthRole,
} from "./auth.interface.js";
import { rateLimiter } from "@/lib/middlewares/redisRateLimiter.js";
import {
  clearAuthSession,
  extractAccessTokenFromRequest,
  revokeAccessToken,
  safePrimeAuthSessionFromAccessToken,
} from "@/lib/redis/authSessionCache.js";
import {
  ADMIN_REFRESH_TOKEN_COOKIE,
  LEARNER_REFRESH_TOKEN_COOKIE,
  REFRESH_ROLE_HINT_HEADER,
  REFRESH_TOKEN_COOKIE,
} from "./auth.constant.js";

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

function normalizeRoleHint(roleHint: unknown): TAuthRole | undefined {
  if (typeof roleHint !== "string") {
    return undefined;
  }

  const normalized = roleHint.trim().toLowerCase();
  if (normalized === "admin" || normalized === "learner") {
    return normalized;
  }

  return undefined;
}

function resolveRoleRefreshCookieName(role: TAuthRole): string {
  return role === "admin"
    ? ADMIN_REFRESH_TOKEN_COOKIE
    : LEARNER_REFRESH_TOKEN_COOKIE;
}

function setRefreshTokenCookies(
  res: Response,
  role: TAuthRole,
  refreshToken: string,
) {
  const options = buildRefreshCookieOptions();
  res.cookie(resolveRoleRefreshCookieName(role), refreshToken, options);
  // Keep legacy cookie for compatibility while role-scoped cookies are adopted.
  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, options);
}

function clearRefreshTokenCookies(res: Response, role?: TAuthRole) {
  const clearOptions = buildRefreshCookieClearOptions();

  if (role) {
    res.clearCookie(resolveRoleRefreshCookieName(role), clearOptions);
  } else {
    res.clearCookie(ADMIN_REFRESH_TOKEN_COOKIE, clearOptions);
    res.clearCookie(LEARNER_REFRESH_TOKEN_COOKIE, clearOptions);
  }

  res.clearCookie(REFRESH_TOKEN_COOKIE, clearOptions);
}

function resolveRoleFromSafeUser(user: { role?: unknown }): TAuthRole {
  return user.role === "admin" ? "admin" : "learner";
}

const loginIpLimiter = rateLimiter({
  namespace: "auth-login-ip",
  limit: 20,
  windowSec: 60,
  keyFn: (req) => {
    const forwardedFor = req.headers["x-forwarded-for"];
    if (typeof forwardedFor === "string" && forwardedFor.trim().length > 0) {
      return forwardedFor.split(",")[0]?.trim() ?? "unknown";
    }

    return req.ip || "unknown";
  },
});

function readRefreshToken(
  req: Request,
  cookieName: string,
): string | undefined {
  const cookieValue = req.cookies?.[cookieName] as unknown;
  if (typeof cookieValue !== "string") {
    return undefined;
  }

  const normalized = cookieValue.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function collectRefreshTokenCandidates(
  req: Request,
  roleHint?: TAuthRole,
): string[] {
  const orderedCookieNames = [
    roleHint ? resolveRoleRefreshCookieName(roleHint) : undefined,
    ADMIN_REFRESH_TOKEN_COOKIE,
    LEARNER_REFRESH_TOKEN_COOKIE,
    REFRESH_TOKEN_COOKIE,
  ].filter((value): value is string => Boolean(value));

  const candidates: string[] = [];

  for (const cookieName of orderedCookieNames) {
    const token = readRefreshToken(req, cookieName);
    if (!token || candidates.includes(token)) {
      continue;
    }

    candidates.push(token);
  }

  return candidates;
}

@singleton()
@Controller("/api/v1/auth")
export class AuthController {
  constructor(@inject(AuthService) private readonly authService: AuthService) {}

  @Post("/login", [loginIpLimiter, authLimiter, validateRequest(LoginSchema)])
  async login(req: Request, res: Response) {
    const payload = req.body as ILoginInput;
    const result = await this.authService.login(payload);

    setRefreshTokenCookies(
      res,
      resolveRoleFromSafeUser(result.user),
      result.refreshToken,
    );

    await safePrimeAuthSessionFromAccessToken({
      accessToken: result.accessToken,
      user: {
        _id: result.user._id,
        email: result.user.email,
        name: result.user.name,
        status: result.user.status,
        role: resolveRoleFromSafeUser(result.user),
      },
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

    setRefreshTokenCookies(res, "admin", result.refreshToken);

    await safePrimeAuthSessionFromAccessToken({
      accessToken: result.accessToken,
      user: {
        _id: result.user._id,
        email: result.user.email,
        name: result.user.name,
        status: result.user.status,
        role: "admin",
      },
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

    setRefreshTokenCookies(res, "learner", result.refreshToken);

    await safePrimeAuthSessionFromAccessToken({
      accessToken: result.accessToken,
      user: {
        _id: result.user._id,
        email: result.user.email,
        name: result.user.name,
        status: result.user.status,
        role: "learner",
      },
    });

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

    setRefreshTokenCookies(res, "learner", result.refreshToken);

    await safePrimeAuthSessionFromAccessToken({
      accessToken: result.accessToken,
      user: {
        _id: result.user._id,
        email: result.user.email,
        name: result.user.name,
        status: result.user.status,
        role: "learner",
      },
    });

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
    const roleHint = normalizeRoleHint(req.header(REFRESH_ROLE_HINT_HEADER));
    const refreshTokenCandidates = collectRefreshTokenCandidates(req, roleHint);

    if (refreshTokenCandidates.length === 0) {
      res
        .status(401)
        .json({ success: false, message: "Refresh token required" });
      return;
    }

    for (const refreshToken of refreshTokenCandidates) {
      try {
        const result = await this.authService.refresh(refreshToken);

        // Rotate refresh token cookie on every refresh to keep active sessions alive.
        setRefreshTokenCookies(res, result.role, result.refreshToken);

        sendResponse(res, {
          statusCode: 200,
          data: { accessToken: result.accessToken },
        });
        return;
      } catch {
        // Try next candidate token if available.
      }
    }

    clearRefreshTokenCookies(res);
    res
      .status(401)
      .json({ success: false, message: "Invalid or expired refresh token" });
  }

  @Post("/logout", [requireAuth])
  async logout(req: AuthRequest, res: Response) {
    const accessToken = extractAccessTokenFromRequest(req as unknown as {
      cookies?: Record<string, unknown>;
      headers?: Record<string, unknown>;
    });

    if (accessToken) {
      await revokeAccessToken(accessToken);
    }

    if (req.user) {
      await clearAuthSession(req.user._id, req.user.role);
    }

    clearRefreshTokenCookies(res, req.user?.role);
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
