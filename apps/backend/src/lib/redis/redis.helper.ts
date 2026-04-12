import logger from "@/lib/logger.js";
import { getRedisClient } from "@/lib/redis/redis.client.js";

export async function getJSON<T>(key: string): Promise<T | null> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return null;
    }

    const raw = await client.get(key);
    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as T;
  } catch (error) {
    logger.warn({ error, key }, "Redis getJSON failed");
    return null;
  }
}

export async function setJSON<T>(
  key: string,
  value: T,
  ttlSeconds: number,
): Promise<boolean> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return false;
    }

    const normalizedTtl = Number.isFinite(ttlSeconds)
      ? Math.max(1, Math.trunc(ttlSeconds))
      : 60;

    await client.set(key, JSON.stringify(value), "EX", normalizedTtl);
    return true;
  } catch (error) {
    logger.warn({ error, key }, "Redis setJSON failed");
    return false;
  }
}

export async function del(...keys: string[]): Promise<number> {
  if (keys.length === 0) {
    return 0;
  }

  try {
    const client = await getRedisClient();
    if (!client) {
      return 0;
    }

    return client.del(...keys);
  } catch (error) {
    logger.warn({ error, keys }, "Redis del failed");
    return 0;
  }
}

export async function exists(key: string): Promise<boolean> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return false;
    }

    return (await client.exists(key)) > 0;
  } catch (error) {
    logger.warn({ error, key }, "Redis exists failed");
    return false;
  }
}

export async function hGetAll<T extends Record<string, string>>(
  key: string,
): Promise<T | null> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return null;
    }

    const result = await client.hgetall(key);
    if (!result || Object.keys(result).length === 0) {
      return null;
    }

    return result as T;
  } catch (error) {
    logger.warn({ error, key }, "Redis hGetAll failed");
    return null;
  }
}

export async function hSetMany(
  key: string,
  fields: Record<string, string | number>,
  ttlSeconds?: number,
): Promise<boolean> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return false;
    }

    const entries = Object.entries(fields).flatMap(([field, value]) => [
      field,
      String(value),
    ]);

    if (entries.length === 0) {
      return false;
    }

    await client.hset(key, ...entries);

    if (typeof ttlSeconds === "number" && Number.isFinite(ttlSeconds)) {
      await client.expire(key, Math.max(1, Math.trunc(ttlSeconds)));
    }

    return true;
  } catch (error) {
    logger.warn({ error, key }, "Redis hSetMany failed");
    return false;
  }
}

export async function hIncrBy(
  key: string,
  field: string,
  increment: number,
): Promise<number | null> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return null;
    }

    return client.hincrby(key, field, Math.trunc(increment));
  } catch (error) {
    logger.warn({ error, key, field }, "Redis hIncrBy failed");
    return null;
  }
}

export async function hGet(key: string, field: string): Promise<string | null> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return null;
    }

    return client.hget(key, field);
  } catch (error) {
    logger.warn({ error, key, field }, "Redis hGet failed");
    return null;
  }
}

export async function setNxEx(
  key: string,
  value: string,
  ttlSeconds: number,
): Promise<boolean> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return false;
    }

    const result = await client.set(
      key,
      value,
      "EX",
      Math.max(1, Math.trunc(ttlSeconds)),
      "NX",
    );

    return result === "OK";
  } catch (error) {
    logger.warn({ error, key }, "Redis setNxEx failed");
    return false;
  }
}

export async function ttl(key: string): Promise<number> {
  try {
    const client = await getRedisClient();
    if (!client) {
      return -2;
    }

    return client.ttl(key);
  } catch (error) {
    logger.warn({ error, key }, "Redis ttl failed");
    return -2;
  }
}
