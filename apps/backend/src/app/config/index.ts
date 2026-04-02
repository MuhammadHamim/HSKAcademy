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
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:5173,http://localhost:5174"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 chars"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 chars"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  BCRYPT_SALT_ROUNDS: z.coerce.number().default(10),

  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  TTS_DEFAULT_VOICE: z.string().default("zh-CN-XiaoxiaoNeural"),
  TTS_MAX_TEXT_LENGTH: z.coerce.number().int().min(20).max(4000).default(500),

  REDIS_URL: z.string().url().optional(),
  REDIS_CACHE_TTL_SECONDS: z.coerce.number().int().min(30).default(900),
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
  TTS_DEFAULT_VOICE: toNonEmptyString(process.env.TTS_DEFAULT_VOICE),
  TTS_MAX_TEXT_LENGTH: sanitizeNumericString(
    process.env.TTS_MAX_TEXT_LENGTH,
    "500",
  ),
  REDIS_URL: toNonEmptyString(process.env.REDIS_URL),
  REDIS_CACHE_TTL_SECONDS: sanitizeNumericString(
    process.env.REDIS_CACHE_TTL_SECONDS,
    "900",
  ),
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
  tts: {
    defaultVoice: resolved.TTS_DEFAULT_VOICE,
    maxTextLength: resolved.TTS_MAX_TEXT_LENGTH,
  },
  redis: {
    url: resolved.REDIS_URL,
    cacheTtlSeconds: resolved.REDIS_CACHE_TTL_SECONDS,
  },
};

export default config;
