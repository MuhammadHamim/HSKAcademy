import config from "@/app/config/index.js";

const normalizedPrefix = config.redis.keyPrefix.trim().replace(/:+$/, "");

export const REDIS_KEY_PREFIX = normalizedPrefix.length > 0 ? normalizedPrefix : "v1";

export function namespacedRedisKey(...segments: Array<string | number>): string {
  const normalizedSegments = segments
    .map((segment) => String(segment).trim())
    .filter((segment) => segment.length > 0);

  if (normalizedSegments.length === 0) {
    return REDIS_KEY_PREFIX;
  }

  return `${REDIS_KEY_PREFIX}:${normalizedSegments.join(":")}`;
}

export function buildSearchCacheKey(query: string, level?: number): string {
  const encodedQuery = encodeURIComponent(query.trim().toLowerCase());
  return namespacedRedisKey("hsk", "search", encodedQuery, level ?? "all");
}
