import type { NextFunction, Request, Response } from "express";
import AppError from "@/lib/errors/AppError.js";
import { TAuthRole } from "@/app/modules/auth/auth.interface.js";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminFirestore,
} from "@/lib/firebase/firebase-admin.js";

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

function extractAccessTokenFromRequest(req: {
  cookies?: Record<string, unknown>;
  headers?: Record<string, unknown>;
}): string | null {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === "string") {
    const normalized = authHeader.trim();
    if (normalized.toLowerCase().startsWith("bearer ")) {
      const token = normalized.slice(7).trim();
      if (token.length > 0) {
        return token;
      }
    }
  }

  const fromCookie = req.cookies?.accessToken;
  if (typeof fromCookie === "string" && fromCookie.trim().length > 0) {
    return fromCookie.trim();
  }

  return null;
}

function normalizeRoleFromClaims(claims: Record<string, unknown>): TAuthRole {
  if (claims.admin === true) {
    return "admin";
  }

  const role =
    typeof claims.role === "string" ? claims.role.trim().toLowerCase() : "";
  if (role === "admin") {
    return "admin";
  }

  return "learner";
}

async function resolveAccessRole(
  uid: string,
  claims: Record<string, unknown>,
): Promise<TAuthRole> {
  const claimRole = normalizeRoleFromClaims(claims);
  if (claimRole === "admin") {
    return "admin";
  }

  const snapshot = await getFirebaseAdminFirestore()
    .collection("users")
    .doc(uid)
    .get();
  const data = snapshot.data();
  if (
    data?.role === "learner" &&
    data.status === "active" &&
    data.managerStatus === "approved"
  ) {
    return "manager";
  }

  return "learner";
}

function isFirebaseAdminConfigurationError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const code = (error as { code?: unknown }).code;
  if (code === "app/invalid-credential") {
    return true;
  }

  const message =
    (error as { message?: unknown }).message ??
    (error as { toString?: () => string }).toString?.();

  if (typeof message !== "string") {
    return false;
  }

  const normalized = message.toLowerCase();
  return (
    normalized.includes("could not load the default credentials") ||
    normalized.includes("failed to determine project id") ||
    normalized.includes("invalid credential") ||
    normalized.includes("metadata.google.internal")
  );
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
  const isSynthesisRequest =
    req.method === "POST" &&
    `${req.baseUrl}${req.path}` === "/api/v1/media/synthesize";
  const authStartedAt = Date.now();
  try {
    const token = extractAccessTokenFromRequest(
      req as unknown as {
        cookies?: Record<string, unknown>;
        headers?: Record<string, unknown>;
      },
    );

    if (!token) {
      throw new AppError(401, "Access token required");
    }

    const auth = getFirebaseAdminAuth();
    const tokenVerificationStartedAt = Date.now();
    const decoded = await auth.verifyIdToken(token, true);
    if (isSynthesisRequest) {
      console.info("[tts] Firebase token verification completed", {
        durationMs: Date.now() - tokenVerificationStartedAt,
      });
    }
    const claims = decoded as unknown as Record<string, unknown>;

    const roleResolutionStartedAt = Date.now();
    const role = await resolveAccessRole(decoded.uid, claims);
    if (isSynthesisRequest) {
      console.info("[tts] role resolution completed", {
        durationMs: Date.now() - roleResolutionStartedAt,
        role,
      });
    }
    const email = typeof decoded.email === "string" ? decoded.email : "";
    const name =
      typeof claims.name === "string" && claims.name.trim().length > 0
        ? claims.name
        : email;

    req.user = {
      _id: decoded.uid,
      email,
      name,
      status: "active",
      role,
      tokenVersion: 0,
    };

    next();
  } catch (error) {
    if (isSynthesisRequest) {
      console.error("[tts] authentication failed", {
        durationMs: Date.now() - authStartedAt,
        message: error instanceof Error ? error.message : String(error),
      });
    }
    if (error instanceof AppError) {
      next(error);
      return;
    }

    if (isFirebaseAdminConfigurationError(error)) {
      next(
        new AppError(
          503,
          "Firebase Admin SDK is not configured on the backend. Configure service account credentials and retry.",
        ),
      );
      return;
    }

    next(new AppError(401, "Invalid or expired Firebase access token"));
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

export const requireContentManager = (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): void => {
  if (req.user?.role !== "admin" && req.user?.role !== "manager") {
    next(new AppError(403, "Approved manager access required"));
    return;
  }
  next();
};
