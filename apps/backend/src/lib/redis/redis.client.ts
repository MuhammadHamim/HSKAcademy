import { Redis as UpstashRedis } from "@upstash/redis";
import { Redis as IORedis, Cluster, type RedisOptions } from "ioredis";
import config from "@/app/config/index.js";
import logger from "@/lib/logger.js";

type ClusterHostPort = { host: string; port: number };

type IORedisClient = IORedis | Cluster;

export type RedisClientMode = "upstash-rest" | "tcp";

type MonitorHandle = {
  on: (
    event: "monitor",
    listener: (time: number, args: string[]) => void,
  ) => void;
};

export type RedisClient = {
  readonly mode: RedisClientMode;
  ping: () => Promise<string>;
  get: (key: string) => Promise<string | null>;
  set: (
    key: string,
    value: string,
    arg3?: "EX" | { ex?: number; nx?: boolean },
    arg4?: number,
    arg5?: "NX",
  ) => Promise<string | null>;
  del: (...keys: string[]) => Promise<number>;
  exists: (key: string) => Promise<number>;
  hgetall: (key: string) => Promise<Record<string, string>>;
  hset: (key: string, ...entries: Array<string | number>) => Promise<number>;
  hincrby: (key: string, field: string, increment: number) => Promise<number>;
  hget: (key: string, field: string) => Promise<string | null>;
  expire: (key: string, seconds: number) => Promise<number>;
  ttl: (key: string) => Promise<number>;
  eval: (
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ) => Promise<unknown>;
  scan: (
    cursor: string,
    matchLiteral?: "MATCH",
    pattern?: string,
    countLiteral?: "COUNT",
    count?: number,
  ) => Promise<[string, string[]]>;
  zadd: (key: string, score: number, member: string) => Promise<number | null>;
  zincrby: (key: string, increment: number, member: string) => Promise<number>;
  zrevrange: (
    key: string,
    start: number,
    stop: number,
    withScores?: "WITHSCORES",
  ) => Promise<string[]>;
  zrevrank: (key: string, member: string) => Promise<number | null>;
  info: (section?: string) => Promise<string>;
  monitor?: () => Promise<MonitorHandle>;
  quit: () => Promise<void>;
  disconnect: () => void;
};

export type RedisConnectionStatus = {
  configuredMode: RedisClientMode | "disabled";
  activeMode: RedisClientMode | "disabled";
  available: boolean;
  bullMqCompatible: boolean;
  reason?: string;
};

class TcpRedisAdapter implements RedisClient {
  readonly mode: RedisClientMode = "tcp";

  constructor(private readonly client: IORedisClient) {}

  ping(): Promise<string> {
    return this.client.ping();
  }

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  set(
    key: string,
    value: string,
    arg3?: "EX" | { ex?: number; nx?: boolean },
    arg4?: number,
    arg5?: "NX",
  ): Promise<string | null> {
    if (arg3 === "EX" && typeof arg4 === "number" && arg5 === "NX") {
      return this.client.set(
        key,
        value,
        "EX",
        Math.max(1, Math.trunc(arg4)),
        "NX",
      );
    }

    if (arg3 === "EX" && typeof arg4 === "number") {
      return this.client.set(key, value, "EX", Math.max(1, Math.trunc(arg4)));
    }

    if (arg3 && typeof arg3 === "object") {
      if (arg3.nx && typeof arg3.ex === "number") {
        return this.client.set(
          key,
          value,
          "EX",
          Math.max(1, Math.trunc(arg3.ex)),
          "NX",
        );
      }

      if (typeof arg3.ex === "number") {
        return this.client.set(
          key,
          value,
          "EX",
          Math.max(1, Math.trunc(arg3.ex)),
        );
      }

      if (arg3.nx) {
        return this.client.set(key, value, "NX");
      }
    }

    return this.client.set(key, value);
  }

  del(...keys: string[]): Promise<number> {
    return this.client.del(...keys);
  }

  exists(key: string): Promise<number> {
    return this.client.exists(key);
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const payload = await this.client.hgetall(key);
    return payload ?? {};
  }

  hset(key: string, ...entries: Array<string | number>): Promise<number> {
    if (entries.length === 0) {
      return Promise.resolve(0);
    }

    return this.client.hset(key, ...entries);
  }

  hincrby(key: string, field: string, increment: number): Promise<number> {
    return this.client.hincrby(key, field, Math.trunc(increment));
  }

  hget(key: string, field: string): Promise<string | null> {
    return this.client.hget(key, field);
  }

  expire(key: string, seconds: number): Promise<number> {
    return this.client.expire(key, Math.max(1, Math.trunc(seconds)));
  }

  ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  eval(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown> {
    return this.client.eval(script, numKeys, ...args);
  }

  scan(
    cursor: string,
    matchLiteral?: "MATCH",
    pattern?: string,
    countLiteral?: "COUNT",
    count?: number,
  ): Promise<[string, string[]]> {
    if (
      matchLiteral === "MATCH" &&
      typeof pattern === "string" &&
      countLiteral === "COUNT" &&
      typeof count === "number"
    ) {
      return this.client.scan(cursor, "MATCH", pattern, "COUNT", count);
    }

    return this.client.scan(cursor);
  }

  zadd(key: string, score: number, member: string): Promise<number | null> {
    return this.client.zadd(key, score, member);
  }

  async zincrby(
    key: string,
    increment: number,
    member: string,
  ): Promise<number> {
    const result = await this.client.zincrby(key, increment, member);
    const parsed = Number(result);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  zrevrange(
    key: string,
    start: number,
    stop: number,
    withScores?: "WITHSCORES",
  ): Promise<string[]> {
    if (withScores === "WITHSCORES") {
      return this.client.zrevrange(key, start, stop, withScores);
    }

    return this.client.zrevrange(key, start, stop);
  }

  zrevrank(key: string, member: string): Promise<number | null> {
    return this.client.zrevrank(key, member);
  }

  info(section?: string): Promise<string> {
    return section ? this.client.info(section) : this.client.info();
  }

  async monitor(): Promise<MonitorHandle> {
    if (
      !("monitor" in this.client) ||
      typeof this.client.monitor !== "function"
    ) {
      throw new Error("Redis MONITOR is not supported by this client");
    }

    return this.client.monitor();
  }

  async quit(): Promise<void> {
    await this.client.quit();
  }

  disconnect(): void {
    this.client.disconnect();
  }
}

class UpstashRedisAdapter implements RedisClient {
  readonly mode: RedisClientMode = "upstash-rest";

  constructor(private readonly client: UpstashRedis) {}

  ping(): Promise<string> {
    return this.client.ping();
  }

  async get(key: string): Promise<string | null> {
    const payload = await this.client.get<unknown>(key);
    return typeof payload === "string"
      ? payload
      : payload == null
        ? null
        : String(payload);
  }

  async set(
    key: string,
    value: string,
    arg3?: "EX" | { ex?: number; nx?: boolean },
    arg4?: number,
    arg5?: "NX",
  ): Promise<string | null> {
    const command: [string, ...Array<string | number | boolean>] = [
      "set",
      key,
      value,
    ];

    if (arg3 === "EX" && typeof arg4 === "number") {
      command.push("EX", Math.max(1, Math.trunc(arg4)));

      if (arg5 === "NX") {
        command.push("NX");
      }
    } else if (arg3 && typeof arg3 === "object") {
      if (typeof arg3.ex === "number") {
        command.push("EX", Math.max(1, Math.trunc(arg3.ex)));
      }

      if (arg3.nx) {
        command.push("NX");
      }
    }

    const result = await this.client.exec<unknown>(command);
    if (result === null) {
      return null;
    }

    return typeof result === "string" ? result : String(result);
  }

  del(...keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return Promise.resolve(0);
    }

    return this.client.del(...keys);
  }

  exists(key: string): Promise<number> {
    return this.client.exists(key);
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const payload = await this.client.hgetall<Record<string, unknown>>(key);

    if (!payload || typeof payload !== "object") {
      return {};
    }

    const normalized: Record<string, string> = {};

    for (const [field, rawValue] of Object.entries(payload)) {
      if (rawValue == null) {
        continue;
      }

      normalized[field] =
        typeof rawValue === "string" ? rawValue : String(rawValue);
    }

    return normalized;
  }

  async hset(key: string, ...entries: Array<string | number>): Promise<number> {
    if (entries.length < 2) {
      return 0;
    }

    const fields: Record<string, string> = {};

    for (let index = 0; index + 1 < entries.length; index += 2) {
      const field = String(entries[index] ?? "").trim();

      if (!field) {
        continue;
      }

      fields[field] = String(entries[index + 1] ?? "");
    }

    if (Object.keys(fields).length === 0) {
      return 0;
    }

    return this.client.hset(key, fields);
  }

  hincrby(key: string, field: string, increment: number): Promise<number> {
    return this.client.hincrby(key, field, Math.trunc(increment));
  }

  async hget(key: string, field: string): Promise<string | null> {
    const payload = await this.client.hget<unknown>(key, field);
    return typeof payload === "string"
      ? payload
      : payload == null
        ? null
        : String(payload);
  }

  expire(key: string, seconds: number): Promise<number> {
    return this.client.expire(key, Math.max(1, Math.trunc(seconds)));
  }

  ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  eval(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown> {
    const keyCount = Math.max(0, Math.trunc(numKeys));
    const normalizedArgs = args.map((arg) => String(arg));
    const keys = normalizedArgs.slice(0, keyCount);
    const scriptArgs = normalizedArgs.slice(keyCount);
    return this.client.eval(script, keys, scriptArgs);
  }

  async scan(
    cursor: string,
    matchLiteral?: "MATCH",
    pattern?: string,
    countLiteral?: "COUNT",
    count?: number,
  ): Promise<[string, string[]]> {
    const command: [string, ...Array<string | number | boolean>] = [
      "scan",
      cursor,
    ];

    if (
      matchLiteral === "MATCH" &&
      typeof pattern === "string" &&
      pattern.trim()
    ) {
      command.push("MATCH", pattern);
    }

    if (
      countLiteral === "COUNT" &&
      typeof count === "number" &&
      Number.isFinite(count)
    ) {
      command.push("COUNT", Math.max(1, Math.trunc(count)));
    }

    const result = await this.client.exec<unknown>(command);

    if (!Array.isArray(result) || result.length < 2) {
      return ["0", []];
    }

    const nextCursor = String(result[0] ?? "0");
    const keysRaw = Array.isArray(result[1]) ? result[1] : [];
    const keys = keysRaw
      .map((item) => String(item ?? "").trim())
      .filter((item) => item.length > 0);

    return [nextCursor, keys];
  }

  zadd(key: string, score: number, member: string): Promise<number | null> {
    return this.client.zadd(key, { score, member });
  }

  zincrby(key: string, increment: number, member: string): Promise<number> {
    return this.client.zincrby(key, increment, member);
  }

  async zrevrange(
    key: string,
    start: number,
    stop: number,
    withScores?: "WITHSCORES",
  ): Promise<string[]> {
    const command: [string, ...Array<string | number | boolean>] = [
      "zrevrange",
      key,
      start,
      stop,
    ];

    if (withScores === "WITHSCORES") {
      command.push("WITHSCORES");
    }

    const result = await this.client.exec<unknown>(command);

    if (!Array.isArray(result)) {
      return [];
    }

    return result
      .map((item) => String(item ?? "").trim())
      .filter((item) => item.length > 0);
  }

  zrevrank(key: string, member: string): Promise<number | null> {
    return this.client.zrevrank(key, member);
  }

  async info(section?: string): Promise<string> {
    const command: [string, ...Array<string | number | boolean>] = section
      ? ["info", section]
      : ["info"];
    const payload = await this.client.exec<unknown>(command);
    return typeof payload === "string" ? payload : String(payload ?? "");
  }

  async quit(): Promise<void> {
    // Upstash REST client is stateless; nothing to close.
  }

  disconnect(): void {
    // Upstash REST client is stateless; nothing to close.
  }
}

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
let tcpClient: IORedisClient | null = null;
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

  if (tcpClient) {
    try {
      tcpClient.disconnect();
    } catch {
      // best effort cleanup
    } finally {
      tcpClient = null;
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

function bindRedisLogging(client: IORedisClient): void {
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

    if (tcpClient === client) {
      tcpClient = null;
      redisClient = null;
    }
  });
}

function hasUpstashConfig(): boolean {
  return Boolean(config.redis.upstashRestUrl && config.redis.upstashRestToken);
}

function hasAnyTcpConfig(clusterNodes: ClusterHostPort[]): boolean {
  return clusterNodes.length > 0 || Boolean(config.redis.url);
}

function resolveConfiguredMode(): RedisClientMode | "disabled" {
  if (hasUpstashConfig()) {
    return "upstash-rest";
  }

  const clusterNodes = parseClusterNodes(config.redis.clusterNodes);
  if (hasAnyTcpConfig(clusterNodes)) {
    return "tcp";
  }

  return "disabled";
}

function hasBullMqTcpConfig(): boolean {
  return Boolean(config.redis.url);
}

function createRedisClient(): RedisClient | null {
  if (hasUpstashConfig()) {
    missingConfigLogged = false;

    return new UpstashRedisAdapter(
      new UpstashRedis({
        url: config.redis.upstashRestUrl,
        token: config.redis.upstashRestToken,
        enableTelemetry: false,
      }),
    );
  }

  const clusterNodes = parseClusterNodes(config.redis.clusterNodes);

  if (clusterNodes.length > 0) {
    const cluster: IORedisClient = new Cluster(clusterNodes, {
      scaleReads: "master",
      redisOptions: buildRedisOptions(),
      clusterRetryStrategy: (attempt) =>
        attempt > MAX_RECONNECT_ATTEMPTS ? null : computeRetryDelay(attempt),
    });

    bindRedisLogging(cluster);
    tcpClient = cluster;
    return new TcpRedisAdapter(cluster);
  }

  if (!config.redis.url) {
    if (!missingConfigLogged) {
      logger.warn("REDIS_URL is not configured; Redis features are disabled");
      missingConfigLogged = true;
    }
    return null;
  }

  missingConfigLogged = false;

  const client: IORedisClient = new IORedis(
    config.redis.url,
    buildRedisOptions(),
  );
  bindRedisLogging(client);
  tcpClient = client;
  return new TcpRedisAdapter(client);
}

async function ensureConnected(client: RedisClient): Promise<void> {
  if (client.mode === "upstash-rest") {
    await client.ping();
    return;
  }

  if (!tcpClient) {
    throw new Error("TCP Redis client was not initialized");
  }

  const status = tcpClient.status;
  if (status === "ready" || status === "connect") {
    return;
  }

  try {
    await tcpClient.connect();
  } catch (error) {
    if (tcpClient.status !== "ready") {
      throw error;
    }
  }
}

export async function getRedisClient(): Promise<RedisClient | null> {
  if (Date.now() < temporarilyUnavailableUntil) {
    return null;
  }

  if (tcpClient && tcpClient.status === "end") {
    tcpClient = null;
    redisClient = null;
  }

  if (redisClient) {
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

export async function getRedisConnectionStatus(): Promise<RedisConnectionStatus> {
  const configuredMode = resolveConfiguredMode();
  const bullMqConfigured = hasBullMqTcpConfig();

  if (configuredMode === "disabled") {
    return {
      configuredMode,
      activeMode: "disabled",
      available: false,
      bullMqCompatible: bullMqConfigured,
      reason:
        "Redis is not configured. Set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN or REDIS_URL",
    };
  }

  const client = await getRedisClient();

  if (!client) {
    return {
      configuredMode,
      activeMode: "disabled",
      available: false,
      bullMqCompatible: bullMqConfigured,
      reason:
        Date.now() < temporarilyUnavailableUntil
          ? "Redis reconnect backoff is active"
          : "Redis client is unavailable",
    };
  }

  try {
    const pong = await client.ping();

    if (pong !== "PONG") {
      return {
        configuredMode,
        activeMode: client.mode,
        available: false,
        bullMqCompatible: bullMqConfigured,
        reason: `Unexpected ping response: ${pong}`,
      };
    }

    return {
      configuredMode,
      activeMode: client.mode,
      available: true,
      bullMqCompatible: bullMqConfigured,
    };
  } catch (error) {
    const details = parseErrorDetails(error);

    return {
      configuredMode,
      activeMode: client.mode,
      available: false,
      bullMqCompatible: bullMqConfigured,
      reason: details.message,
    };
  }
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
    tcpClient = null;
    temporarilyUnavailableUntil = 0;
  }
}
