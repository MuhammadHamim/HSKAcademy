import { createClient } from "redis";
import config from "@/app/config/index.js";
import logger from "@/lib/logger.js";

type RedisConnection = ReturnType<typeof createClient>;
export type { RedisConnection };

type MemoryCacheRecord = {
  value: string;
  expiresAt: number;
};

export type CacheSource = "redis" | "memory";

const MEMORY_CACHE_MAX_ENTRIES = 1000;
const REDIS_RETRY_BACKOFF_MS = 30_000;

const memoryCache = new Map<string, MemoryCacheRecord>();

let redisClient: RedisConnection | null = null;
let redisConnectPromise: Promise<RedisConnection | null> | null = null;
let redisRetryAfter = 0;

function normalizeTtl(ttlSeconds: number): number {
  return Number.isFinite(ttlSeconds) && ttlSeconds > 0
    ? Math.floor(ttlSeconds)
    : 300;
}

function pruneMemoryCache(now = Date.now()): void {
  for (const [key, record] of memoryCache.entries()) {
    if (record.expiresAt <= now) {
      memoryCache.delete(key);
    }
  }

  while (memoryCache.size > MEMORY_CACHE_MAX_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (!oldestKey) {
      break;
    }
    memoryCache.delete(oldestKey);
  }
}

function setMemoryCache(key: string, value: string, ttlSeconds: number): void {
  const ttlMs = normalizeTtl(ttlSeconds) * 1000;
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });

  pruneMemoryCache();
}

function getMemoryCache(key: string): string | null {
  const record = memoryCache.get(key);

  if (!record) {
    return null;
  }

  if (record.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }

  return record.value;
}

export async function getRedisClientConnection(): Promise<RedisConnection | null> {
  if (!config.redis.url) {
    return null;
  }

  if (Date.now() < redisRetryAfter) {
    return null;
  }

  if (!redisClient) {
    redisClient = createClient({
      url: config.redis.url,
      socket: {
        connectTimeout: 1500,
      },
    });

    redisClient.on("error", (error) => {
      logger.warn({ error }, "Redis client reported an error");
    });
  }

  if (redisClient.isOpen) {
    return redisClient;
  }

  if (!redisConnectPromise) {
    redisConnectPromise = redisClient
      .connect()
      .then(() => redisClient)
      .catch((error) => {
        redisRetryAfter = Date.now() + REDIS_RETRY_BACKOFF_MS;
        logger.warn(
          { error },
          "Redis unavailable, using memory cache fallback",
        );
        return null;
      })
      .finally(() => {
        redisConnectPromise = null;
      });
  }

  return redisConnectPromise;
}

export async function getCachedJson<T>(
  key: string,
): Promise<{ source: CacheSource; value: T } | null> {
  const redis = await getRedisClientConnection();

  if (redis) {
    try {
      const cached = await redis.get(key);
      if (cached) {
        return {
          source: "redis",
          value: JSON.parse(cached) as T,
        };
      }
    } catch (error) {
      logger.warn({ error }, "Redis read failed, continuing with memory cache");
    }
  }

  const memoryCached = getMemoryCache(key);

  if (!memoryCached) {
    return null;
  }

  try {
    return {
      source: "memory",
      value: JSON.parse(memoryCached) as T,
    };
  } catch {
    memoryCache.delete(key);
    return null;
  }
}

export async function setCachedJson<T>(
  key: string,
  value: T,
  ttlSeconds = config.redis.cacheTtlSeconds,
): Promise<void> {
  const payload = JSON.stringify(value);
  const normalizedTtl = normalizeTtl(ttlSeconds);

  setMemoryCache(key, payload, normalizedTtl);

  const redis = await getRedisClientConnection();

  if (!redis) {
    return;
  }

  try {
    await redis.set(key, payload, {
      EX: normalizedTtl,
    });
  } catch (error) {
    logger.warn({ error }, "Redis write failed, memory cache remains active");
  }
}
