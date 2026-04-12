import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import config from "@/app/config/index.js";
import AppError from "@/lib/errors/AppError.js";
import { AdminModel } from "@/app/modules/admin/admin.model.js";
import { UserModel } from "@/app/modules/user/user.model.js";
import { TAuthRole } from "@/app/modules/auth/auth.interface.js";
import {
  extractAccessTokenFromRequest,
  isJtiRevoked,
  readAuthSession,
  secondsUntilUnixEpoch,
  storeAuthSession,
} from "@/lib/redis/authSessionCache.js";

export interface AuthRequest extends Request {
  user?: {
    _id: string;
    email: string;
    name: string;
    status: "active" | "inactive";
    role: TAuthRole;
    tokenVersion: number;
  };
}

/**
 * Verifies the JWT access token from the Authorization header or cookie.
 * Attaches user to req.user.
 */
export const requireAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const token = extractAccessTokenFromRequest(req as unknown as {
      cookies?: Record<string, unknown>;
      headers?: Record<string, unknown>;
    });

    if (!token) throw new AppError(401, "Access token required");

    const decoded = jwt.verify(token, config.jwt.accessSecret) as {
      _id: string;
      email: string;
      role: TAuthRole;
      tokenVersion: number;
      jti?: string;
      exp?: number;
    };

    if (await isJtiRevoked(decoded.jti)) {
      throw new AppError(401, "Access token has been revoked");
    }

    const cachedSession = await readAuthSession(decoded._id, decoded.role);
    if (
      cachedSession &&
      cachedSession.status === "active" &&
      cachedSession.tokenVersion === decoded.tokenVersion
    ) {
      req.user = {
        _id: cachedSession.userId,
        email: cachedSession.email,
        name: cachedSession.name,
        status: cachedSession.status,
        role: cachedSession.role,
        tokenVersion: cachedSession.tokenVersion,
      };

      next();
      return;
    }

    const account =
      decoded.role === "admin"
        ? await AdminModel.findById(decoded._id).select("-passwordHash").exec()
        : await UserModel.findById(decoded._id).select("-passwordHash").exec();

    if (!account) throw new AppError(401, "User not found");

    if (account.status !== "active") {
      throw new AppError(403, "Account is inactive");
    }

    if (decoded.tokenVersion !== account.tokenVersion) {
      throw new AppError(401, "Token is no longer valid");
    }

    req.user = {
      _id: String(account._id),
      email: account.email,
      name: account.name,
      status: account.status,
      role: decoded.role,
      tokenVersion: account.tokenVersion,
    };

    await storeAuthSession(
      {
        userId: String(account._id),
        email: account.email,
        name: account.name,
        status: account.status,
        role: decoded.role,
        tokenVersion: account.tokenVersion,
      },
      secondsUntilUnixEpoch(decoded.exp),
    );

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Restricts route to admin role only. Must come after requireAuth.
 */
export const requireAdmin = (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): void => {
  if (req.user?.role !== "admin") {
    next(new AppError(403, "Admin access required"));
    return;
  }
  next();
};
