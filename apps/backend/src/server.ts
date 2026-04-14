import "reflect-metadata";
import app from "./app.js";
import config from "@/app/config/index.js";
import logger from "@/lib/logger.js";
import { getRedisConnectionStatus } from "@/lib/redis/redis.client.js";
import { startRedisMemoryMonitor } from "@/lib/redis/redis.observability.js";

// Vercel serverless: @vercel/node expects a default export of the Express app.
export default app;

async function main(): Promise<void> {
  try {
    app.listen(config.port, () => {
      logger.info(
        `🚀 HSKAcademy API running on port ${config.port} [${config.NODE_ENV}]`,
      );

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
