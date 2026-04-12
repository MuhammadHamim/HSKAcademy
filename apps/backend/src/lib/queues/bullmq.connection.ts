import { Redis } from "ioredis";
import config from "@/app/config/index.js";
import logger from "@/lib/logger.js";

let bullMqConnection: Redis | null = null;
let temporarilyUnavailableUntil = 0;
let lastErrorLogAt = 0;

const MAX_RETRY_DELAY_MS = 10_000;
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

function computeRetryDelay(attempt: number): number {
  const exponent = Math.max(0, attempt - 1);
  const delay = BASE_RETRY_DELAY_MS * 2 ** exponent;
  return Math.min(delay, MAX_RETRY_DELAY_MS);
}

function shouldThrottle(lastAt: number): boolean {
  return Date.now() - lastAt < LOG_THROTTLE_MS;
}

function parseErrorDetails(error: unknown): { code?: string; message: string } {
  if (error && typeof error === "object") {
    const maybeCode = (error as { code?: unknown }).code;
    const maybeMessage = (error as { message?: unknown }).message;

    return {
      code: typeof maybeCode === "string" ? maybeCode : undefined,
      message:
        typeof maybeMessage === "string"
          ? maybeMessage
          : "Unknown BullMQ Redis error",
    };
  }

  if (error instanceof Error) {
    return { message: error.message };
  }

  return { message: "Unknown BullMQ Redis error" };
}

function markBullMqUnavailable(error: unknown): void {
  temporarilyUnavailableUntil = Date.now() + CONNECTION_BACKOFF_MS;

  if (!shouldThrottle(lastErrorLogAt)) {
    const details = parseErrorDetails(error);
    logger.warn(
      {
        code: details.code,
        message: details.message,
        retryInSeconds: Math.ceil(CONNECTION_BACKOFF_MS / 1000),
      },
      "BullMQ Redis unavailable; queue features disabled temporarily",
    );
    lastErrorLogAt = Date.now();
  }

  if (bullMqConnection) {
    try {
      bullMqConnection.disconnect();
    } catch {
      // best effort cleanup
    } finally {
      bullMqConnection = null;
    }
  }
}

export function getBullMqConnection(): Redis | null {
  if (Date.now() < temporarilyUnavailableUntil) {
    return null;
  }

  if (bullMqConnection && bullMqConnection.status === "end") {
    bullMqConnection = null;
  }

  if (bullMqConnection) {
    return bullMqConnection;
  }

  if (!config.redis.url) {
    if (config.redis.upstashRestUrl && config.redis.upstashRestToken) {
      logger.warn(
        "BullMQ disabled in Upstash REST mode. Queue workers require TCP Redis via REDIS_URL",
      );
    } else {
      logger.warn("BullMQ disabled because REDIS_URL is not configured");
    }
    return null;
  }

  bullMqConnection = new Redis(config.redis.url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy: (attempt) =>
      attempt > MAX_RECONNECT_ATTEMPTS ? null : computeRetryDelay(attempt),
    tls: config.redis.tls ? {} : undefined,
  });

  bullMqConnection.on("ready", () => {
    temporarilyUnavailableUntil = 0;
  });

  bullMqConnection.on("error", (error: unknown) => {
    const details = parseErrorDetails(error);
    if (details.code && CONNECTION_ERROR_CODES.has(details.code)) {
      markBullMqUnavailable(error);
      return;
    }

    if (!shouldThrottle(lastErrorLogAt)) {
      logger.warn(
        { code: details.code, message: details.message },
        "BullMQ Redis connection error",
      );
      lastErrorLogAt = Date.now();
    }
  });

  return bullMqConnection;
}

export async function closeBullMqConnection(): Promise<void> {
  if (!bullMqConnection) {
    return;
  }

  try {
    await bullMqConnection.quit();
  } catch {
    bullMqConnection.disconnect();
  } finally {
    bullMqConnection = null;
    temporarilyUnavailableUntil = 0;
  }
}
