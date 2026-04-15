import jwt from "jsonwebtoken";
import type { TAuthRole } from "@/app/modules/auth/auth.interface.js";
import logger from "@/lib/logger.js";
import {
  del,
  exists,
  hGetAll,
  hSetMany,
  setNxEx,
  ttl,
} from "@/lib/redis/redis.helper.js";
import { namespacedRedisKey } from "@/lib/redis/redis.keys.js";

export type AuthSessionRecord = {
  userId: string;
  email: string;
  name: string;
  status: "active" | "inactive";
  role: TAuthRole;
  tokenVersion: number;
};

type DecodedAccessPayload = {
  _id?: string;
  email?: string;
  role?: TAuthRole;
  tokenVersion?: number;
  jti?: string;
  exp?: number;
};

function getSessionKey(userId: string, role: TAuthRole): string {
  return namespacedRedisKey("session", "user", userId, role);
}

function getRevokedJtiKey(jti: string): string {
  return namespacedRedisKey("auth", "revoked-jti", jti, "access");
}

function normalizeTtlSeconds(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 1;
  }

  return Math.max(1, Math.trunc(value));
}

export function secondsUntilUnixEpoch(exp?: number): number {
  if (!exp || !Number.isFinite(exp)) {
    return 1;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  return Math.max(1, Math.trunc(exp - nowSeconds));
}

export function decodeJwtPayload(token: string): DecodedAccessPayload | null {
  try {
    const decoded = jwt.decode(token);
    if (!decoded || typeof decoded !== "object") {
      return null;
    }

    return decoded as DecodedAccessPayload;
  } catch {
    return null;
  }
}

export async function storeAuthSession(
  session: AuthSessionRecord,
  ttlSeconds: number,
): Promise<void> {
  const sessionKey = getSessionKey(session.userId, session.role);

  await hSetMany(
    sessionKey,
    {
      userId: session.userId,
      email: session.email,
      name: session.name,
      status: session.status,
      role: session.role,
      tokenVersion: session.tokenVersion,
    },
    normalizeTtlSeconds(ttlSeconds),
  );
}

export async function primeAuthSessionFromAccessToken(input: {
  accessToken: string;
  user: {
    _id: string;
    email: string;
    name: string;
    status: "active" | "inactive";
    role: TAuthRole;
    tokenVersion?: number;
  };
}): Promise<void> {
  const decoded = decodeJwtPayload(input.accessToken);
  const ttlSeconds = secondsUntilUnixEpoch(decoded?.exp);

  await storeAuthSession(
    {
      userId: input.user._id,
      email: input.user.email,
      name: input.user.name,
      status: input.user.status,
      role: input.user.role,
      tokenVersion: Number(
        decoded?.tokenVersion ?? input.user.tokenVersion ?? 0,
      ),
    },
    ttlSeconds,
  );
}

export async function readAuthSession(
  userId: string,
  role: TAuthRole,
): Promise<AuthSessionRecord | null> {
  const key = getSessionKey(userId, role);
  const session = await hGetAll<Record<string, string>>(key);

  if (!session) {
    return null;
  }

  const tokenVersion = Number(session.tokenVersion ?? "0");

  return {
    userId,
    email: session.email ?? "",
    name: session.name ?? "",
    status: session.status === "inactive" ? "inactive" : "active",
    role,
    tokenVersion: Number.isFinite(tokenVersion) ? tokenVersion : 0,
  };
}

export async function clearAuthSession(
  userId: string,
  role: TAuthRole,
): Promise<void> {
  const key = getSessionKey(userId, role);
  await del(key);
}

export async function revokeJti(
  jti: string,
  ttlSeconds: number,
): Promise<void> {
  const key = getRevokedJtiKey(jti);
  await setNxEx(key, "1", normalizeTtlSeconds(ttlSeconds));
}

export async function isJtiRevoked(jti?: string): Promise<boolean> {
  if (!jti) {
    return false;
  }

  const key = getRevokedJtiKey(jti);
  return exists(key);
}

export async function revokeAccessToken(token: string): Promise<void> {
  const decoded = decodeJwtPayload(token);

  if (!decoded?.jti) {
    return;
  }

  const ttlSeconds = secondsUntilUnixEpoch(decoded.exp);
  await revokeJti(decoded.jti, ttlSeconds);
}

export async function getRevocationTtl(jti: string): Promise<number> {
  return ttl(getRevokedJtiKey(jti));
}

export function extractAccessTokenFromRequest(req: {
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

export async function safePrimeAuthSessionFromAccessToken(input: {
  accessToken: string;
  user: {
    _id: string;
    email: string;
    name: string;
    status: "active" | "inactive";
    role: TAuthRole;
    tokenVersion?: number;
  };
}) {
  try {
    await primeAuthSessionFromAccessToken(input);
  } catch (error) {
    logger.warn(
      { error, userId: input.user._id },
      "Failed to prime auth session in Redis",
    );
  }
}
