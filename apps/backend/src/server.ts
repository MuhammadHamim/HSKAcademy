import "reflect-metadata";
import { container } from "tsyringe";
import app from "./app.js";
import config from "@/app/config/index.js";
import { DictionaryService } from "@/app/modules/dictionary/dictionary.service.js";
import { connectDB } from "@/lib/db.js";
import logger from "@/lib/logger.js";
import { getRedisConnectionStatus } from "@/lib/redis/redis.client.js";
import { startRedisMemoryMonitor } from "@/lib/redis/redis.observability.js";
import { startProgressWriteThroughWorker } from "@/app/modules/progress/progress-realtime.service.js";
import { startLeaderboardResetWorker } from "@/app/modules/leaderboard/leaderboard.service.js";

// Vercel serverless: @vercel/node expects a default export of the Express app.
export default app;

async function main(): Promise<void> {
  try {
    await connectDB();
    app.listen(config.port, () => {
      logger.info(
        `🚀 HSKAcademy API running on port ${config.port} [${config.NODE_ENV}]`,
      );

      if (config.dictionary.warmupOnStart) {
        logger.info(
          {
            delayMs: config.dictionary.warmupDelayMs,
          },
          "Dictionary warmup scheduled in background",
        );

        const warmupTimer = setTimeout(() => {
          const dictionaryService = container.resolve(DictionaryService);

          void dictionaryService
            .reindex(false)
            .then(async () => {
              const primeQuery = config.dictionary.warmupPrimeQuery.trim();
              if (primeQuery.length === 0) {
                return;
              }

              await dictionaryService.search({
                query: primeQuery,
                limit: 5,
              });
            })
            .catch((error) => {
              logger.warn({ error }, "Dictionary warm indexing skipped");
            });
        }, config.dictionary.warmupDelayMs);

        if (typeof warmupTimer.unref === "function") {
          warmupTimer.unref();
        }
      } else {
        logger.info(
          "Dictionary warmup on startup is disabled to prioritize first-response latency",
        );
      }

      void getRedisConnectionStatus()
        .then((redisStatus) => {
          logger.info(
            {
              configuredMode: redisStatus.configuredMode,
              activeMode: redisStatus.activeMode,
              available: redisStatus.available,
              bullMqCompatible: redisStatus.bullMqCompatible,
              reason: redisStatus.reason,
            },
            "Redis connection status",
          );

          if (!redisStatus.available) {
            logger.warn(
              "Redis unavailable; starting backend in degraded mode (Redis monitor/queues disabled)",
            );
            return;
          }

          if (config.redis.freePlanMode) {
            logger.warn(
              "REDIS_FREE_PLAN_MODE is enabled; skipping Redis monitor and BullMQ workers to reduce command usage",
            );
            return;
          }

          startRedisMemoryMonitor();

          if (!config.redis.bullMqWorkersEnabled) {
            logger.warn(
              "BULLMQ_WORKERS_ENABLED=false; queue workers are disabled while Redis cache remains active",
            );
            return;
          }

          if (!redisStatus.bullMqCompatible) {
            logger.warn(
              "BullMQ workers require TCP Redis (REDIS_URL); queue workers are disabled in Upstash REST mode",
            );
            return;
          }

          startProgressWriteThroughWorker();
          startLeaderboardResetWorker();
        })
        .catch((error) => {
          logger.warn(
            { error },
            "Redis availability check failed; monitor/queues disabled",
          );
        });
    });
  } catch (error) {
    logger.error({ error }, "Failed to start server");
    process.exit(1);
  }
}

// Local/Docker: start HTTP server normally.
// Vercel: @vercel/node handles requests through the default export.
if (!process.env.VERCEL) {
  main();
}
