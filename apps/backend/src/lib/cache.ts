import { Redis as UpstashRedis } from "@upstash/redis";
import { createClient } from "redis";
import config from "@/app/config/index.js";
import logger from "@/lib/logger.js";

type NodeRedisConnection = ReturnType<typeof createClient>;

export type RedisConnection = {
  get: (key: string) => Promise<string | null>;
  set: (
    key: string,
    value: string,
    options?: { EX?: number },
  ) => Promise<unknown>;
  incr: (key: string) => Promise<number>;
  hSet: (key: string, value: Record<string, string>) => Promise<number>;
  hGetAll: (key: string) => Promise<Record<string, string>>;
  hmGet: (key: string, fields: string[]) => Promise<Array<string | null>>;
  del: (keys: string[] | string, ...restKeys: string[]) => Promise<number>;
};

type MemoryCacheRecord = {
  value: string;
  expiresAt: number;
};

export type CacheSource = "redis" | "memory";

const MEMORY_CACHE_MAX_ENTRIES = 1000;
const REDIS_RETRY_BACKOFF_MS = 30_000;
const NAMESPACE_VERSION_REFRESH_MS = 5_000;

const memoryCache = new Map<string, MemoryCacheRecord>();
const memoryNamespaceVersions = new Map<string, number>();
const namespaceVersionLastSyncAt = new Map<string, number>();
const namespaceVersionRefreshInFlight = new Map<string, Promise<void>>();

let redisClient: RedisConnection | null = null;
let nodeRedisClient: NodeRedisConnection | null = null;
let redisConnectPromise: Promise<RedisConnection | null> | null = null;
let redisRetryAfter = 0;
let missingConfigLogged = false;

class NodeRedisAdapter implements RedisConnection {
  constructor(private readonly client: NodeRedisConnection) {}

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  set(key: string, value: string, options?: { EX?: number }): Promise<unknown> {
    const normalizedTtl = normalizeOptionalTtl(options?.EX);

    if (typeof normalizedTtl === "number") {
      return this.client.set(key, value, { EX: normalizedTtl });
    }

    return this.client.set(key, value);
  }

  incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  hSet(key: string, value: Record<string, string>): Promise<number> {
    if (Object.keys(value).length === 0) {
      return Promise.resolve(0);
    }

    return this.client.hSet(key, value);
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    const payload = await this.client.hGetAll(key);
    return payload ?? {};
  }

  async hmGet(key: string, fields: string[]): Promise<Array<string | null>> {
    if (fields.length === 0) {
      return [];
    }

    return this.client.hmGet(key, fields);
  }

  del(keys: string[] | string, ...restKeys: string[]): Promise<number> {
    const normalizedKeys = normalizeDeleteKeys(keys, restKeys);

    if (normalizedKeys.length === 0) {
      return Promise.resolve(0);
    }

    return this.client.del(normalizedKeys);
  }
}

class UpstashRedisAdapter implements RedisConnection {
  constructor(private readonly client: UpstashRedis) {}

  async get(key: string): Promise<string | null> {
    const payload = await this.client.get<string>(key);
    return typeof payload === "string" ? payload : null;
  }

  set(key: string, value: string, options?: { EX?: number }): Promise<unknown> {
    const normalizedTtl = normalizeOptionalTtl(options?.EX);

    if (typeof normalizedTtl === "number") {
      return this.client.set(key, value, { ex: normalizedTtl });
    }

    return this.client.set(key, value);
  }

  incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  hSet(key: string, value: Record<string, string>): Promise<number> {
    if (Object.keys(value).length === 0) {
      return Promise.resolve(0);
    }

    return this.client.hset(key, value);
  }

  async hGetAll(key: string): Promise<Record<string, string>> {
    const payload = await this.client.hgetall<Record<string, unknown>>(key);

    if (!payload || typeof payload !== "object") {
      return {};
    }

    const normalized: Record<string, string> = {};

    for (const [field, rawValue] of Object.entries(payload)) {
      if (typeof rawValue === "string") {
        normalized[field] = rawValue;
      } else if (rawValue != null) {
        normalized[field] = String(rawValue);
      }
    }

    return normalized;
  }

  async hmGet(key: string, fields: string[]): Promise<Array<string | null>> {
    if (fields.length === 0) {
      return [];
    }

    const payload = await this.client.exec<Array<unknown>>([
      "hmget",
      key,
      ...fields,
    ]);

    if (!Array.isArray(payload)) {
      return fields.map(() => null);
    }

    return payload.map((value) =>
      typeof value === "string" ? value : value == null ? null : String(value),
    );
  }

  del(keys: string[] | string, ...restKeys: string[]): Promise<number> {
    const normalizedKeys = normalizeDeleteKeys(keys, restKeys);

    if (normalizedKeys.length === 0) {
      return Promise.resolve(0);
    }

    return this.client.del(...normalizedKeys);
  }
}

function normalizeTtl(ttlSeconds: number): number {
  return Number.isFinite(ttlSeconds) && ttlSeconds > 0
    ? Math.floor(ttlSeconds)
    : 300;
}

function normalizeOptionalTtl(ttlSeconds?: number): number | undefined {
  if (typeof ttlSeconds !== "number" || !Number.isFinite(ttlSeconds)) {
    return undefined;
  }

  const normalized = Math.floor(ttlSeconds);
  return normalized > 0 ? normalized : undefined;
}

function normalizeDeleteKeys(
  keys: string[] | string,
  restKeys: string[],
): string[] {
  const allKeys = (Array.isArray(keys) ? keys : [keys]).concat(restKeys);

  return allKeys.map((key) => key.trim()).filter((key) => key.length > 0);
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

function getVersionStorageKey(namespace: string): string {
  return `cache:version:${namespace}`;
}

function getMemoryNamespaceVersion(namespace: string): number {
  const current = memoryNamespaceVersions.get(namespace);
  if (typeof current === "number" && Number.isFinite(current) && current > 0) {
    return Math.trunc(current);
  }

  memoryNamespaceVersions.set(namespace, 1);
  return 1;
}

async function refreshNamespaceVersionFromRedis(
  namespace: string,
): Promise<void> {
  const existingRefresh = namespaceVersionRefreshInFlight.get(namespace);
  if (existingRefresh) {
    await existingRefresh;
    return;
  }

  const refreshPromise = (async () => {
    const redis = await getRedisClientConnection();
    if (!redis) {
      namespaceVersionLastSyncAt.set(namespace, Date.now());
      return;
    }

    const versionStorageKey = getVersionStorageKey(namespace);

    try {
      const current = await redis.get(versionStorageKey);
      const parsedCurrent = Number.parseInt(current ?? "", 10);

      if (Number.isFinite(parsedCurrent) && parsedCurrent > 0) {
        memoryNamespaceVersions.set(namespace, Math.trunc(parsedCurrent));
      } else {
        await redis.set(versionStorageKey, "1");
        memoryNamespaceVersions.set(namespace, 1);
      }

      namespaceVersionLastSyncAt.set(namespace, Date.now());
    } catch (error) {
      logger.warn({ error }, "Redis cache namespace version read failed");
    }
  })().finally(() => {
    namespaceVersionRefreshInFlight.delete(namespace);
  });

  namespaceVersionRefreshInFlight.set(namespace, refreshPromise);
  await refreshPromise;
}

function markRedisTemporarilyUnavailable(error: unknown): void {
  redisRetryAfter = Date.now() + REDIS_RETRY_BACKOFF_MS;
  redisClient = null;

  if (nodeRedisClient) {
    try {
      nodeRedisClient.disconnect();
    } catch {
      // best effort cleanup
    } finally {
      nodeRedisClient = null;
    }
  }

  logger.warn(
    { error },
    "Redis unavailable for dictionary cache, using memory fallback",
  );
}

function hasUpstashRestConfig(): boolean {
  return Boolean(config.redis.upstashRestUrl && config.redis.upstashRestToken);
}

async function getNodeRedisConnection(): Promise<NodeRedisConnection | null> {
  if (!config.redis.url) {
    return null;
  }

  if (!nodeRedisClient) {
    nodeRedisClient = createClient({
      url: config.redis.url,
      socket: {
        connectTimeout: 1500,
      },
    });

    nodeRedisClient.on("error", (error) => {
      logger.warn({ error }, "Redis client reported an error");
    });
  }

  if (nodeRedisClient.isOpen) {
    return nodeRedisClient;
  }

  await nodeRedisClient.connect();
  return nodeRedisClient;
}

export async function getRedisClientConnection(): Promise<RedisConnection | null> {
  const hasUpstash = hasUpstashRestConfig();
  const hasRedisUrl = Boolean(config.redis.url);

  if (!hasUpstash && !hasRedisUrl) {
    if (!missingConfigLogged) {
      logger.warn(
        "Dictionary cache Redis is disabled. Set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN or REDIS_URL",
      );
      missingConfigLogged = true;
    }
    return null;
  }

  if (
    !hasUpstash &&
    (config.redis.upstashRestUrl || config.redis.upstashRestToken)
  ) {
    if (!missingConfigLogged) {
      logger.warn(
        "Upstash dictionary cache config is incomplete. Both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required",
      );
      missingConfigLogged = true;
    }
  }

  if (redisClient) {
    return redisClient;
  }

  if (Date.now() < redisRetryAfter) {
    return null;
  }

  if (!redisConnectPromise) {
    redisConnectPromise = Promise.resolve()
      .then(async () => {
        if (hasUpstash) {
          missingConfigLogged = false;
          return new UpstashRedisAdapter(
            new UpstashRedis({
              url: config.redis.upstashRestUrl,
              token: config.redis.upstashRestToken,
              enableTelemetry: false,
            }),
          );
        }

        const nodeConnection = await getNodeRedisConnection();

        if (!nodeConnection) {
          return null;
        }

        missingConfigLogged = false;
        return new NodeRedisAdapter(nodeConnection);
      })
      .catch((error) => {
        markRedisTemporarilyUnavailable(error);
        return null;
      })
      .finally(() => {
        redisConnectPromise = null;
      });
  }

  const resolvedConnection = await redisConnectPromise;

  if (resolvedConnection) {
    redisClient = resolvedConnection;
    redisRetryAfter = 0;
  }

  return resolvedConnection;
}

export async function getCachedJson<T>(
  key: string,
): Promise<{ source: CacheSource; value: T } | null> {
  const memoryCached = getMemoryCache(key);

  if (memoryCached) {
    try {
      return {
        source: "memory",
        value: JSON.parse(memoryCached) as T,
      };
    } catch {
      memoryCache.delete(key);
    }
  }

  if (config.redis.freePlanMode) {
    return null;
  }

  const redis = await getRedisClientConnection();

  if (redis) {
    try {
      const cached = await redis.get(key);
      if (cached) {
        try {
          return {
            source: "redis",
            value: JSON.parse(cached) as T,
          };
        } catch {
          return null;
        }
      }
    } catch (error) {
      logger.warn({ error }, "Redis read failed, continuing with memory cache");
    }
  }

  return null;
}

export async function setCachedJson<T>(
  key: string,
  value: T,
  ttlSeconds = config.redis.cacheTtlSeconds,
): Promise<void> {
  const payload = JSON.stringify(value);
  const normalizedTtl = normalizeTtl(ttlSeconds);

  setMemoryCache(key, payload, normalizedTtl);

  if (config.redis.freePlanMode) {
    return;
  }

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

export async function getCacheNamespaceVersion(
  namespace: string,
): Promise<number> {
  const normalizedNamespace = namespace.trim().toLowerCase();
  if (!normalizedNamespace) {
    return 1;
  }

  if (config.redis.freePlanMode) {
    return getMemoryNamespaceVersion(normalizedNamespace);
  }

  const localVersion = getMemoryNamespaceVersion(normalizedNamespace);
  const lastSyncedAt = namespaceVersionLastSyncAt.get(normalizedNamespace) ?? 0;

  if (Date.now() - lastSyncedAt >= NAMESPACE_VERSION_REFRESH_MS) {
    // Avoid blocking request paths on cold Redis connection handshakes.
    void refreshNamespaceVersionFromRedis(normalizedNamespace);
  }

  return localVersion;
}

export async function bumpCacheNamespaceVersion(
  namespace: string,
): Promise<number> {
  const normalizedNamespace = namespace.trim().toLowerCase();
  if (!normalizedNamespace) {
    return 1;
  }

  const memoryNext = getMemoryNamespaceVersion(normalizedNamespace) + 1;
  memoryNamespaceVersions.set(normalizedNamespace, memoryNext);
  namespaceVersionLastSyncAt.set(normalizedNamespace, Date.now());

  if (config.redis.freePlanMode) {
    return memoryNext;
  }

  const redis = await getRedisClientConnection();
  if (!redis) {
    return memoryNext;
  }

  const versionStorageKey = getVersionStorageKey(normalizedNamespace);

  try {
    const bumped = await redis.incr(versionStorageKey);
    const normalized = Math.max(1, Math.trunc(bumped));
    memoryNamespaceVersions.set(normalizedNamespace, normalized);
    namespaceVersionLastSyncAt.set(normalizedNamespace, Date.now());
    return normalized;
  } catch (error) {
    logger.warn({ error }, "Redis cache namespace version bump failed");
    return memoryNext;
  }
}
