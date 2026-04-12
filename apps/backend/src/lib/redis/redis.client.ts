import { Redis as IORedis, Cluster, type RedisOptions } from "ioredis";
import config from "@/app/config/index.js";
import logger from "@/lib/logger.js";

type ClusterHostPort = { host: string; port: number };

export type RedisClient = IORedis | Cluster;

const MAX_RETRY_DELAY_MS = 30_000;
const BASE_RETRY_DELAY_MS = 200;
const MAX_RECONNECT_ATTEMPTS = 6;
const CONNECTION_BACKOFF_MS = 30_000;
const LOG_THROTTLE_MS = 15_000;

const CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
]);

let redisClient: RedisClient | null = null;
let connectingPromise: Promise<RedisClient | null> | null = null;
let lifecycleRegistered = false;
let temporarilyUnavailableUntil = 0;
let lastConnectionFailureLogAt = 0;
let lastEventLogAt = 0;
let missingConfigLogged = false;

function parseErrorDetails(error: unknown): { code?: string; message: string } {
  if (error && typeof error === "object") {
    const maybeCode = (error as { code?: unknown }).code;
    const maybeMessage = (error as { message?: unknown }).message;

    return {
      code: typeof maybeCode === "string" ? maybeCode : undefined,
      message:
        typeof maybeMessage === "string" ? maybeMessage : "Unknown Redis error",
    };
  }

  if (error instanceof Error) {
    return { message: error.message };
  }

  return { message: "Unknown Redis error" };
}

function shouldThrottle(lastAt: number): boolean {
  return Date.now() - lastAt < LOG_THROTTLE_MS;
}

function markTemporarilyUnavailable(error: unknown): void {
  temporarilyUnavailableUntil = Date.now() + CONNECTION_BACKOFF_MS;

  if (!shouldThrottle(lastConnectionFailureLogAt)) {
    const details = parseErrorDetails(error);
    logger.warn(
      {
        code: details.code,
        message: details.message,
        retryInSeconds: Math.ceil(CONNECTION_BACKOFF_MS / 1000),
      },
      "Redis unavailable; running in degraded mode",
    );
    lastConnectionFailureLogAt = Date.now();
  }

  if (redisClient) {
    try {
      redisClient.disconnect();
    } catch {
      // best effort cleanup
    } finally {
      redisClient = null;
    }
  }
}

function computeRetryDelay(attempt: number): number {
  const exponent = Math.max(0, attempt - 1);
  const delay = BASE_RETRY_DELAY_MS * 2 ** exponent;
  return Math.min(delay, MAX_RETRY_DELAY_MS);
}

function parseClusterNodes(raw?: string): ClusterHostPort[] {
  if (!raw) {
    return [];
  }

  const nodes: ClusterHostPort[] = [];

  for (const entryRaw of raw.split(",")) {
    const entry = entryRaw.trim();
    if (!entry) {
      continue;
    }

    const [hostPart, portPart] = entry.split(":");
    const host = hostPart?.trim();
    const port = Number(portPart?.trim());

    if (!host || !Number.isFinite(port) || port <= 0) {
      continue;
    }

    nodes.push({ host, port });
  }

  return nodes;
}

function buildRedisOptions(): RedisOptions {
  const options: RedisOptions = {
    lazyConnect: true,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    retryStrategy: (attempt) =>
      attempt > MAX_RECONNECT_ATTEMPTS ? null : computeRetryDelay(attempt),
  };

  if (config.redis.username) {
    options.username = config.redis.username;
  }

  if (config.redis.password) {
    options.password = config.redis.password;
  }

  if (config.redis.tls) {
    options.tls = {};
  }

  return options;
}

function registerLifecycleHandlers(): void {
  if (lifecycleRegistered) {
    return;
  }

  lifecycleRegistered = true;

  const shutdown = async (signal: string) => {
    const activeClient = redisClient;

    if (!activeClient) {
      return;
    }

    try {
      await activeClient.quit();
      logger.info({ signal }, "Redis client closed gracefully");
    } catch (error) {
      logger.warn(
        { error, signal },
        "Redis graceful shutdown failed, forcing disconnect",
      );
      try {
        activeClient.disconnect();
      } catch {
        // Best effort shutdown path.
      }
    }

    if (redisClient === activeClient) {
      redisClient = null;
    }
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

function bindRedisLogging(client: RedisClient): void {
  client.on("connect", () => {
    logger.info("Redis connection established");
  });

  client.on("ready", () => {
    logger.info("Redis client ready");
  });

  client.on("reconnecting", () => {
    if (shouldThrottle(lastEventLogAt)) {
      return;
    }

    logger.warn("Redis reconnecting");
    lastEventLogAt = Date.now();
  });

  client.on("error", (error: unknown) => {
    if (shouldThrottle(lastEventLogAt)) {
      return;
    }

    const details = parseErrorDetails(error);
    logger.warn(
      { code: details.code, message: details.message },
      "Redis client error",
    );
    lastEventLogAt = Date.now();

    if (details.code && CONNECTION_ERROR_CODES.has(details.code)) {
      markTemporarilyUnavailable(error);
    }
  });

  client.on("end", () => {
    logger.warn("Redis connection ended");
  });
}

function createRedisClient(): RedisClient | null {
  const clusterNodes = parseClusterNodes(config.redis.clusterNodes);

  if (clusterNodes.length > 0) {
    const cluster = new Cluster(clusterNodes, {
      scaleReads: "master",
      redisOptions: buildRedisOptions(),
      clusterRetryStrategy: (attempt) =>
        attempt > MAX_RECONNECT_ATTEMPTS ? null : computeRetryDelay(attempt),
    });

    bindRedisLogging(cluster);
    return cluster;
  }

  if (!config.redis.url) {
    if (!missingConfigLogged) {
      logger.warn("REDIS_URL is not configured; Redis features are disabled");
      missingConfigLogged = true;
    }
    return null;
  }

  missingConfigLogged = false;

  const client = new IORedis(config.redis.url, buildRedisOptions());
  bindRedisLogging(client);
  return client;
}

async function ensureConnected(client: RedisClient): Promise<void> {
  const status = client.status;
  if (status === "ready" || status === "connect") {
    return;
  }

  try {
    await client.connect();
  } catch (error) {
    if (client.status !== "ready") {
      throw error;
    }
  }
}

export async function getRedisClient(): Promise<RedisClient | null> {
  if (Date.now() < temporarilyUnavailableUntil) {
    return null;
  }

  if (redisClient && redisClient.status === "end") {
    redisClient = null;
  }

  if (redisClient && redisClient.status === "ready") {
    return redisClient;
  }

  if (!connectingPromise) {
    connectingPromise = (async () => {
      if (!redisClient) {
        redisClient = createRedisClient();
        registerLifecycleHandlers();
      }

      if (!redisClient) {
        return null;
      }

      await ensureConnected(redisClient);
      temporarilyUnavailableUntil = 0;
      return redisClient;
    })()
      .catch((error) => {
        markTemporarilyUnavailable(error);
        return null;
      })
      .finally(() => {
        connectingPromise = null;
      });
  }

  return connectingPromise;
}

export async function pingRedis(): Promise<boolean> {
  const client = await getRedisClient();
  if (!client) {
    return false;
  }

  try {
    const pong = await client.ping();
    return pong === "PONG";
  } catch (error) {
    logger.warn({ error }, "Redis ping failed");
    return false;
  }
}

export async function closeRedisClient(): Promise<void> {
  if (!redisClient) {
    return;
  }

  try {
    await redisClient.quit();
  } catch {
    redisClient.disconnect();
  } finally {
    redisClient = null;
    temporarilyUnavailableUntil = 0;
  }
}
