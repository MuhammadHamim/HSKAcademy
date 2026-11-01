import dotenv from "dotenv";
import path from "path";
import { existsSync } from "fs";
import { z } from "zod";

// Load .env from app dir first, then monorepo root (apps/backend -> root).
const localEnv = path.join(process.cwd(), ".env");
const rootEnv = path.join(process.cwd(), "..", "..", ".env");
dotenv.config({ path: existsSync(localEnv) ? localEnv : rootEnv });

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().default("mongodb://127.0.0.1:27017/hsk-academy"),
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:5173,http://localhost:5174"),

  JWT_ACCESS_SECRET: z
    .string()
    .default("insecure-fallback-access-secret-change-in-production-0000000001"),
  JWT_REFRESH_SECRET: z
    .string()
    .default(
      "insecure-fallback-refresh-secret-change-in-production-0000000001",
    ),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  BCRYPT_SALT_ROUNDS: z.coerce.number().default(10),

  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_PATH: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),

  TTS_DEFAULT_VOICE: z.string().default("zh-CN-XiaoxiaoNeural"),
  TTS_MAX_TEXT_LENGTH: z.coerce.number().int().min(20).max(4000).default(500),
  TTS_CONNECTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(5000)
    .max(120000)
    .default(30000),
  TTS_SYNTHESIS_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(10000)
    .max(180000)
    .default(90000),
  TTS_SYNTHESIS_RETRIES: z.coerce.number().int().min(0).max(3).default(2),
  DICTIONARY_WARMUP_ON_START: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  DICTIONARY_WARMUP_DELAY_MS: z.coerce
    .number()
    .int()
    .min(0)
    .max(120000)
    .default(10000),
  DICTIONARY_WARMUP_PRIME_QUERY: z.string().trim().max(64).default("你好"),

  REDIS_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .refine(
      (value) =>
        value === undefined || z.string().url().safeParse(value).success,
      "Invalid URL",
    ),
  UPSTASH_REDIS_REST_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined))
    .refine(
      (value) =>
        value === undefined || z.string().url().safeParse(value).success,
      "Invalid URL",
    ),
  UPSTASH_REDIS_REST_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  REDIS_CACHE_TTL_SECONDS: z.coerce.number().int().min(30).default(900),
  REDIS_KEY_PREFIX: z.string().trim().default("v1"),
  REDIS_CLUSTER_NODES: z.string().optional(),
  REDIS_USERNAME: z.string().optional(),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_TLS: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  REDIS_FREE_PLAN_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  BULLMQ_WORKERS_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
});

type ConfigIssue = {
  path: string;
  message: string;
};

const FALLBACKS = {
  MONGODB_URI: "mongodb://127.0.0.1:27017/hsk-academy",
  JWT_ACCESS_SECRET:
    "insecure-fallback-access-secret-change-in-production-0000000001",
  JWT_REFRESH_SECRET:
    "insecure-fallback-refresh-secret-change-in-production-0000000001",
};

const parsed = envSchema.safeParse(process.env);

const configIssues: ConfigIssue[] = parsed.success
  ? []
  : parsed.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));

if (configIssues.length > 0) {
  console.error("⚠️ Invalid environment variables detected.");
  console.error(
    configIssues.map((issue) => `- ${issue.path}: ${issue.message}`).join("\n"),
  );
  console.error("⚠️ Boot continues with safe fallbacks for diagnostics.");
}

function toNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeNodeEnv(
  value: unknown,
): "development" | "production" | "test" {
  if (value === "development" || value === "production" || value === "test") {
    return value;
  }

  return "development";
}

function ensureMinSecret(value: unknown, fallback: string): string {
  const text = toNonEmptyString(value);
  if (text && text.length >= 32) {
    return text;
  }

  return fallback;
}

function sanitizeNumericString(value: unknown, fallback: string): string {
  const text = toNonEmptyString(value);
  if (!text) {
    return fallback;
  }

  const parsed = Number(text);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return text;
}

const sanitizedEnv = {
  NODE_ENV: sanitizeNodeEnv(process.env.NODE_ENV),
  PORT: sanitizeNumericString(process.env.PORT, "5000"),
  MONGODB_URI:
    toNonEmptyString(process.env.MONGODB_URI) ?? FALLBACKS.MONGODB_URI,
  CORS_ORIGIN: process.env.CORS_ORIGIN,
  JWT_ACCESS_SECRET: ensureMinSecret(
    process.env.JWT_ACCESS_SECRET,
    FALLBACKS.JWT_ACCESS_SECRET,
  ),
  JWT_REFRESH_SECRET: ensureMinSecret(
    process.env.JWT_REFRESH_SECRET,
    FALLBACKS.JWT_REFRESH_SECRET,
  ),
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN,
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN,
  BCRYPT_SALT_ROUNDS: sanitizeNumericString(
    process.env.BCRYPT_SALT_ROUNDS,
    "10",
  ),
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
  FIREBASE_SERVICE_ACCOUNT_PATH: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  FIREBASE_SERVICE_ACCOUNT_JSON: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  TTS_DEFAULT_VOICE: toNonEmptyString(process.env.TTS_DEFAULT_VOICE),
  TTS_MAX_TEXT_LENGTH: sanitizeNumericString(
    process.env.TTS_MAX_TEXT_LENGTH,
    "500",
  ),
  TTS_CONNECTION_TIMEOUT_MS: sanitizeNumericString(
    process.env.TTS_CONNECTION_TIMEOUT_MS,
    "30000",
  ),
  TTS_SYNTHESIS_TIMEOUT_MS: sanitizeNumericString(
    process.env.TTS_SYNTHESIS_TIMEOUT_MS,
    "90000",
  ),
  TTS_SYNTHESIS_RETRIES: sanitizeNumericString(
    process.env.TTS_SYNTHESIS_RETRIES,
    "2",
  ),
  DICTIONARY_WARMUP_ON_START:
    toNonEmptyString(process.env.DICTIONARY_WARMUP_ON_START) ?? "false",
  DICTIONARY_WARMUP_DELAY_MS: sanitizeNumericString(
    process.env.DICTIONARY_WARMUP_DELAY_MS,
    "10000",
  ),
  DICTIONARY_WARMUP_PRIME_QUERY:
    toNonEmptyString(process.env.DICTIONARY_WARMUP_PRIME_QUERY) ?? "你好",
  REDIS_URL: toNonEmptyString(process.env.REDIS_URL),
  UPSTASH_REDIS_REST_URL: toNonEmptyString(process.env.UPSTASH_REDIS_REST_URL),
  UPSTASH_REDIS_REST_TOKEN: toNonEmptyString(
    process.env.UPSTASH_REDIS_REST_TOKEN,
  ),
  REDIS_CACHE_TTL_SECONDS: sanitizeNumericString(
    process.env.REDIS_CACHE_TTL_SECONDS,
    "900",
  ),
  REDIS_KEY_PREFIX: toNonEmptyString(process.env.REDIS_KEY_PREFIX) ?? "v1",
  REDIS_CLUSTER_NODES: toNonEmptyString(process.env.REDIS_CLUSTER_NODES),
  REDIS_USERNAME: toNonEmptyString(process.env.REDIS_USERNAME),
  REDIS_PASSWORD: toNonEmptyString(process.env.REDIS_PASSWORD),
  REDIS_TLS: toNonEmptyString(process.env.REDIS_TLS) ?? "false",
  REDIS_FREE_PLAN_MODE:
    toNonEmptyString(process.env.REDIS_FREE_PLAN_MODE) ?? "false",
  BULLMQ_WORKERS_ENABLED:
    toNonEmptyString(process.env.BULLMQ_WORKERS_ENABLED) ?? "true",
};

const resolved = envSchema.parse(sanitizedEnv);

export const configValidation = {
  isValid: configIssues.length === 0,
  issues: configIssues,
};

const config = {
  NODE_ENV: resolved.NODE_ENV,
  port: resolved.PORT,
  database_url: resolved.MONGODB_URI,
  corsOrigin: resolved.CORS_ORIGIN,
  jwt: {
    accessSecret: resolved.JWT_ACCESS_SECRET,
    refreshSecret: resolved.JWT_REFRESH_SECRET,
    accessExpiresIn: resolved.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: resolved.JWT_REFRESH_EXPIRES_IN,
  },
  bcryptSaltRounds: resolved.BCRYPT_SALT_ROUNDS,
  cloudinary: {
    cloudName: resolved.CLOUDINARY_CLOUD_NAME,
    apiKey: resolved.CLOUDINARY_API_KEY,
    apiSecret: resolved.CLOUDINARY_API_SECRET,
  },
  firebase: {
    projectId: resolved.FIREBASE_PROJECT_ID,
    serviceAccountPath: resolved.FIREBASE_SERVICE_ACCOUNT_PATH,
    serviceAccountJson: resolved.FIREBASE_SERVICE_ACCOUNT_JSON,
  },
  tts: {
    defaultVoice: resolved.TTS_DEFAULT_VOICE,
    maxTextLength: resolved.TTS_MAX_TEXT_LENGTH,
    connectionTimeoutMs: resolved.TTS_CONNECTION_TIMEOUT_MS,
    synthesisTimeoutMs: resolved.TTS_SYNTHESIS_TIMEOUT_MS,
    synthesisRetries: resolved.TTS_SYNTHESIS_RETRIES,
  },
  dictionary: {
    warmupOnStart: resolved.DICTIONARY_WARMUP_ON_START,
    warmupDelayMs: resolved.DICTIONARY_WARMUP_DELAY_MS,
    warmupPrimeQuery: resolved.DICTIONARY_WARMUP_PRIME_QUERY,
  },
  redis: {
    url: resolved.REDIS_URL,
    upstashRestUrl: resolved.UPSTASH_REDIS_REST_URL,
    upstashRestToken: resolved.UPSTASH_REDIS_REST_TOKEN,
    cacheTtlSeconds: resolved.REDIS_CACHE_TTL_SECONDS,
    keyPrefix: resolved.REDIS_KEY_PREFIX,
    clusterNodes: resolved.REDIS_CLUSTER_NODES,
    username: resolved.REDIS_USERNAME,
    password: resolved.REDIS_PASSWORD,
    tls: resolved.REDIS_TLS,
    freePlanMode: resolved.REDIS_FREE_PLAN_MODE,
    bullMqWorkersEnabled: resolved.BULLMQ_WORKERS_ENABLED,
  },
};

export default config;
