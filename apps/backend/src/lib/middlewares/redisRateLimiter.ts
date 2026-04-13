import type { Request, RequestHandler } from "express";
import config from "@/app/config/index.js";
import { getRedisClient } from "@/lib/redis/redis.client.js";
import { namespacedRedisKey } from "@/lib/redis/redis.keys.js";
import logger from "@/lib/logger.js";

type RateLimiterOptions = {
  namespace: string;
  limit: number;
  windowSec: number;
  keyFn: (req: Request) => string;
};

type InMemoryBucket = {
  count: number;
  expiresAt: number;
};

const inMemoryBuckets = new Map<string, InMemoryBucket>();

const INCR_WITH_EXPIRE_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
return {current, ttl}
`;

function evaluateInMemoryBucket(
  key: string,
  windowSec: number,
): { count: number; ttl: number } {
  const now = Date.now();
  const windowMs = Math.max(1, windowSec) * 1000;
  const existing = inMemoryBuckets.get(key);

  if (!existing || existing.expiresAt <= now) {
    inMemoryBuckets.set(key, {
      count: 1,
      expiresAt: now + windowMs,
    });
    return { count: 1, ttl: Math.max(1, windowSec) };
  }

  existing.count += 1;

  if (inMemoryBuckets.size > 20_000) {
    for (const [bucketKey, bucket] of inMemoryBuckets.entries()) {
      if (bucket.expiresAt <= now) {
        inMemoryBuckets.delete(bucketKey);
      }
    }
  }

  return {
    count: existing.count,
    ttl: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
  };
}

export function rateLimiter({
  namespace,
  limit,
  windowSec,
  keyFn,
}: RateLimiterOptions): RequestHandler {
  return async (req, res, next) => {
    const rawKey = keyFn(req).trim();

    if (!rawKey) {
      next();
      return;
    }

    const bucket = Math.floor(Date.now() / (windowSec * 1000));
    const key = namespacedRedisKey("rate-limit", namespace, rawKey, bucket);

    if (config.redis.freePlanMode) {
      const { count, ttl } = evaluateInMemoryBucket(key, windowSec);

      if (count > limit) {
        res.setHeader("Retry-After", String(ttl));
        res.status(429).json({
          success: false,
          message: "Rate limit exceeded",
          errorSources: [
            {
              path: req.path,
              message: `Allowed ${limit} requests per ${windowSec} seconds`,
            },
          ],
        });
        return;
      }

      next();
      return;
    }

    try {
      const client = await getRedisClient();
      if (!client) {
        next();
        return;
      }

      const result = (await client.eval(
        INCR_WITH_EXPIRE_LUA,
        1,
        key,
        String(windowSec),
      )) as [number, number] | null;

      const count = Number(result?.[0] ?? 0);
      const ttl = Math.max(1, Number(result?.[1] ?? windowSec));

      if (count > limit) {
        res.setHeader("Retry-After", String(ttl));
        res.status(429).json({
          success: false,
          message: "Rate limit exceeded",
          errorSources: [
            {
              path: req.path,
              message: `Allowed ${limit} requests per ${windowSec} seconds`,
            },
          ],
        });
        return;
      }
    } catch (error) {
      logger.warn({ error, path: req.path }, "Redis rate limiter failed open");
      next();
      return;
    }

    next();
  };
}
