import logger from "@/lib/logger.js";
import { getRedisClient } from "@/lib/redis/redis.client.js";

type CacheStatus = "HIT" | "MISS" | "BYPASS";

const endpointCounters = new Map<
  string,
  { total: number; hit: number; miss: number; bypass: number }
>();

let memoryMonitorInterval: NodeJS.Timeout | null = null;

export function recordCacheStatus(endpoint: string, status: CacheStatus): void {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  const current = endpointCounters.get(endpoint) ?? {
    total: 0,
    hit: 0,
    miss: 0,
    bypass: 0,
  };

  current.total += 1;
  if (status === "HIT") current.hit += 1;
  if (status === "MISS") current.miss += 1;
  if (status === "BYPASS") current.bypass += 1;

  endpointCounters.set(endpoint, current);

  if (current.total % 25 === 0) {
    const hitRate = ((current.hit / current.total) * 100).toFixed(1);
    logger.info(
      {
        endpoint,
        total: current.total,
        hit: current.hit,
        miss: current.miss,
        bypass: current.bypass,
        hitRate: `${hitRate}%`,
      },
      "Redis cache ratio",
    );
  }
}

function parseRedisMemoryInfo(info: string) {
  const lines = info.split("\n");
  const dictionary = new Map<string, string>();

  for (const line of lines) {
    const [key, value] = line.split(":");
    if (!key || value === undefined) {
      continue;
    }
    dictionary.set(key.trim(), value.trim());
  }

  const used = Number(dictionary.get("used_memory") ?? "0");
  const max = Number(dictionary.get("maxmemory") ?? "0");

  return {
    usedMemoryBytes: Number.isFinite(used) ? used : 0,
    maxMemoryBytes: Number.isFinite(max) ? max : 0,
  };
}

export function startRedisMemoryMonitor(intervalMs = 60_000): void {
  if (memoryMonitorInterval || process.env.NODE_ENV === "test") {
    return;
  }

  memoryMonitorInterval = setInterval(() => {
    void (async () => {
      const client = await getRedisClient();
      if (!client) {
        return;
      }

      try {
        const info = await client.info("memory");
        const { usedMemoryBytes, maxMemoryBytes } = parseRedisMemoryInfo(info);

        if (maxMemoryBytes <= 0) {
          return;
        }

        const usageRatio = usedMemoryBytes / maxMemoryBytes;
        if (usageRatio >= 0.8) {
          logger.warn(
            {
              usedMemoryBytes,
              maxMemoryBytes,
              usagePercent: Number((usageRatio * 100).toFixed(2)),
            },
            "Redis memory usage is above 80%",
          );
        }
      } catch (error) {
        logger.warn({ error }, "Redis memory monitor failed");
      }
    })();
  }, intervalMs);

  memoryMonitorInterval.unref();
}

export async function startRedisMonitorInDevelopment(): Promise<void> {
  if (process.env.NODE_ENV !== "development") {
    return;
  }

  const client = await getRedisClient();
  if (!client) {
    return;
  }

  if (!("monitor" in client) || typeof client.monitor !== "function") {
    return;
  }

  // Use this only for short local debugging sessions; MONITOR is expensive.
  try {
    const monitor = await client.monitor();
    monitor.on("monitor", (time: number, args: string[]) => {
      logger.debug({ time, args }, "Redis MONITOR event");
    });
  } catch (error) {
    logger.warn({ error }, "Failed to start Redis MONITOR mode");
  }
}
