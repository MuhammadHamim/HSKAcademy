import type { Request, RequestHandler } from "express";
import { getRedisClient } from "@/lib/redis/redis.client.js";
import { namespacedRedisKey } from "@/lib/redis/redis.keys.js";
import logger from "@/lib/logger.js";

type RateLimiterOptions = {
  namespace: string;
  limit: number;
  windowSec: number;
  keyFn: (req: Request) => string;
};

const INCR_WITH_EXPIRE_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
return {current, ttl}
`;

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
