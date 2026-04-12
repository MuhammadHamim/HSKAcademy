import { del, exists } from "@/lib/redis/redis.helper.js";
import { getRedisClient } from "@/lib/redis/redis.client.js";
import { namespacedRedisKey } from "@/lib/redis/redis.keys.js";
import logger from "@/lib/logger.js";

const DEFAULT_SCAN_COUNT = 200;

export async function invalidateKeysByPattern(
  rawPattern: string,
  scanCount = DEFAULT_SCAN_COUNT,
): Promise<number> {
  const client = await getRedisClient();
  if (!client) {
    return 0;
  }

  let cursor = "0";
  let deleted = 0;

  const namespacedPattern = namespacedRedisKey(rawPattern);

  try {
    do {
      const [nextCursor, keys] = await client.scan(
        cursor,
        "MATCH",
        namespacedPattern,
        "COUNT",
        scanCount,
      );

      cursor = nextCursor;

      if (keys.length > 0) {
        deleted += await del(...keys);
      }
    } while (cursor !== "0");

    return deleted;
  } catch (error) {
    logger.warn({ error, namespacedPattern }, "SCAN-based invalidation failed");
    return deleted;
  }
}

export async function invalidateUserProgressKeys(userId: string): Promise<number> {
  return invalidateKeysByPattern(`user:${userId}:*`);
}

export async function keyExists(rawKey: string): Promise<boolean> {
  return exists(namespacedRedisKey(rawKey));
}
