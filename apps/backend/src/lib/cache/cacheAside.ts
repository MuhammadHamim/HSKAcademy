import type { Request, Response } from "express";
import logger from "@/lib/logger.js";
import { getJSON, setJSON } from "@/lib/redis/redis.helper.js";
import { recordCacheStatus } from "@/lib/redis/redis.observability.js";
import { namespacedRedisKey } from "@/lib/redis/redis.keys.js";

type CacheAsideParams<T> = {
  req: Request;
  res: Response;
  key: string;
  ttlSeconds: number;
  fetcher: () => Promise<T>;
  endpointLabel: string;
};

export async function cacheAside<T>({
  req,
  res,
  key,
  ttlSeconds,
  fetcher,
  endpointLabel,
}: CacheAsideParams<T>): Promise<T> {
  const cacheKey = namespacedRedisKey(key);

  try {
    const cached = await getJSON<T>(cacheKey);
    if (cached !== null) {
      res.setHeader("X-Cache", "HIT");
      recordCacheStatus(endpointLabel, "HIT");
      return cached;
    }

    const fresh = await fetcher();
    void setJSON(cacheKey, fresh, ttlSeconds);

    res.setHeader("X-Cache", "MISS");
    recordCacheStatus(endpointLabel, "MISS");
    return fresh;
  } catch (error) {
    logger.warn({ error, cacheKey, path: req.path }, "cacheAside failed; bypassing cache");

    const fallbackValue = await fetcher();
    res.setHeader("X-Cache", "BYPASS");
    recordCacheStatus(endpointLabel, "BYPASS");
    return fallbackValue;
  }
}
