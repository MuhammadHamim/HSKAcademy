import {
  bumpCacheNamespaceVersion,
  getCachedJson,
  getCacheNamespaceVersion,
  setCachedJson,
} from "@/lib/cache.js";
import { invalidateKeysByPattern } from "@/lib/redis/redis.invalidation.js";

const PUBLIC_CONTENT_CACHE_NAMESPACE = "learner-public-content";
const PUBLIC_CONTENT_CACHE_PREFIX = "learner-public-content";
const PUBLIC_CONTENT_CACHE_TTL_SECONDS = 900;

type PublicContentCacheStats = {
  hits: number;
  misses: number;
  writes: number;
  hitRatio: number;
  generatedAt: string;
};

const publicContentCacheCounters = {
  hits: 0,
  misses: 0,
  writes: 0,
};

function normalizePrimitiveCacheValue(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return null;
}

export function buildPublicContentCacheQuery(
  query: Record<string, unknown>,
): string {
  const params = new URLSearchParams();

  for (const key of Object.keys(query).sort((left, right) =>
    left.localeCompare(right),
  )) {
    const rawValue = query[key];

    if (Array.isArray(rawValue)) {
      for (const entry of rawValue) {
        const normalized = normalizePrimitiveCacheValue(entry);
        if (normalized !== null) {
          params.append(key, normalized);
        }
      }
      continue;
    }

    const normalized = normalizePrimitiveCacheValue(rawValue);
    if (normalized !== null) {
      params.append(key, normalized);
    }
  }

  return params.toString();
}

async function buildVersionedPublicContentCacheKey(segment: string) {
  const normalizedSegment = segment.trim();
  const cacheVersion = await getCacheNamespaceVersion(
    PUBLIC_CONTENT_CACHE_NAMESPACE,
  );

  return `${PUBLIC_CONTENT_CACHE_PREFIX}:v${cacheVersion}:${normalizedSegment}`;
}

export async function readThroughPublicContentCache<T>(
  segment: string,
  loader: () => Promise<T>,
): Promise<T> {
  const cacheKey = await buildVersionedPublicContentCacheKey(segment);
  const cached = await getCachedJson<T>(cacheKey);

  if (cached) {
    publicContentCacheCounters.hits += 1;
    return cached.value;
  }

  publicContentCacheCounters.misses += 1;

  const freshValue = await loader();
  await setCachedJson(cacheKey, freshValue, PUBLIC_CONTENT_CACHE_TTL_SECONDS);
  publicContentCacheCounters.writes += 1;
  return freshValue;
}

export async function invalidatePublicContentCache(): Promise<void> {
  await Promise.all([
    bumpCacheNamespaceVersion(PUBLIC_CONTENT_CACHE_NAMESPACE),
    invalidateKeysByPattern("hsk:*"),
  ]);
}

export function getPublicContentCacheStats(): PublicContentCacheStats {
  const totalReads =
    publicContentCacheCounters.hits + publicContentCacheCounters.misses;

  return {
    hits: publicContentCacheCounters.hits,
    misses: publicContentCacheCounters.misses,
    writes: publicContentCacheCounters.writes,
    hitRatio: totalReads > 0 ? publicContentCacheCounters.hits / totalReads : 0,
    generatedAt: new Date().toISOString(),
  };
}
