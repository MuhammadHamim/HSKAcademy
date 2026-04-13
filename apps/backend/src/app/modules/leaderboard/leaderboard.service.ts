import { Queue, Worker } from "bullmq";
import { injectable } from "tsyringe";
import { getBullMqConnection } from "@/lib/queues/bullmq.connection.js";
import { getRedisClient } from "@/lib/redis/redis.client.js";
import { namespacedRedisKey } from "@/lib/redis/redis.keys.js";
import logger from "@/lib/logger.js";

type LeaderboardResetJob = {
  scope: "weekly";
};

type LeaderboardEntry = {
  userId: string;
  score: number;
};

const LEADERBOARD_RESET_QUEUE = "leaderboard-reset";
const LEADERBOARD_RESET_SCHEDULER = "leaderboard-weekly-reset";
const REDIS_SCAN_BATCH_SIZE = 1000;
const WORKER_DRAIN_DELAY_SECONDS = 60;
const WORKER_STALLED_CHECK_INTERVAL_MS = 120_000;
const COMPLETED_JOB_RETENTION_SECONDS = 7 * 24 * 60 * 60;
const FAILED_JOB_RETENTION_SECONDS = 30 * 24 * 60 * 60;
const COMPLETED_JOB_RETENTION_COUNT = 100;
const FAILED_JOB_RETENTION_COUNT = 300;

let resetQueue: Queue<LeaderboardResetJob> | null = null;
let resetWorker: Worker<LeaderboardResetJob> | null = null;

function leaderboardWeeklyKey(level: number): string {
  return namespacedRedisKey("leaderboard", "hsk", level, "weekly");
}

function getQueue(): Queue<LeaderboardResetJob> | null {
  if (resetQueue) {
    return resetQueue;
  }

  const connection = getBullMqConnection();
  if (!connection) {
    return null;
  }

  resetQueue = new Queue<LeaderboardResetJob>(LEADERBOARD_RESET_QUEUE, {
    connection,
    defaultJobOptions: {
      removeOnComplete: {
        age: COMPLETED_JOB_RETENTION_SECONDS,
        count: COMPLETED_JOB_RETENTION_COUNT,
      },
      removeOnFail: {
        age: FAILED_JOB_RETENTION_SECONDS,
        count: FAILED_JOB_RETENTION_COUNT,
      },
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 1000,
      },
    },
  });

  return resetQueue;
}

@injectable()
export class LeaderboardService {
  async addScore(level: number, userId: string, xp: number): Promise<void> {
    try {
      const client = await getRedisClient();
      if (!client) {
        return;
      }

      const key = leaderboardWeeklyKey(level);
      await client.zadd(key, xp, userId);
    } catch (error) {
      logger.warn({ error, level, userId }, "Failed to add leaderboard score");
    }
  }

  async incrementScore(level: number, userId: string, xpDelta: number): Promise<void> {
    try {
      const client = await getRedisClient();
      if (!client) {
        return;
      }

      const key = leaderboardWeeklyKey(level);
      await client.zincrby(key, xpDelta, userId);
    } catch (error) {
      logger.warn({ error, level, userId }, "Failed to increment leaderboard score");
    }
  }

  async getTop(level: number, limit = 50): Promise<LeaderboardEntry[]> {
    try {
      const client = await getRedisClient();
      if (!client) {
        return [];
      }

      const key = leaderboardWeeklyKey(level);
      const rows = await client.zrevrange(
        key,
        0,
        Math.max(0, limit - 1),
        "WITHSCORES",
      );

      const entries: LeaderboardEntry[] = [];

      for (let index = 0; index < rows.length; index += 2) {
        const userId = rows[index];
        const scoreRaw = rows[index + 1];

        if (!userId || !scoreRaw) {
          continue;
        }

        const score = Number(scoreRaw);
        entries.push({ userId, score: Number.isFinite(score) ? score : 0 });
      }

      return entries;
    } catch (error) {
      logger.warn({ error, level }, "Failed to fetch leaderboard top list");
      return [];
    }
  }

  async getUserRank(level: number, userId: string): Promise<number | null> {
    try {
      const client = await getRedisClient();
      if (!client) {
        return null;
      }

      const key = leaderboardWeeklyKey(level);
      const rank = await client.zrevrank(key, userId);

      if (rank === null) {
        return null;
      }

      return rank + 1;
    } catch (error) {
      logger.warn({ error, level, userId }, "Failed to fetch leaderboard rank");
      return null;
    }
  }

  async resetWeeklyLeaderboards(): Promise<void> {
    try {
      const client = await getRedisClient();
      if (!client) {
        return;
      }

      let cursor = "0";
      const pattern = namespacedRedisKey("leaderboard", "hsk", "*", "weekly");

      do {
        const [nextCursor, keys] = await client.scan(
          cursor,
          "MATCH",
          pattern,
          "COUNT",
          REDIS_SCAN_BATCH_SIZE,
        );
        cursor = nextCursor;

        if (keys.length > 0) {
          await client.del(...keys);
        }
      } while (cursor !== "0");
    } catch (error) {
      logger.warn({ error }, "Failed to reset weekly leaderboards");
    }
  }
}

export function startLeaderboardResetWorker(): void {
  if (resetWorker) {
    return;
  }

  const connection = getBullMqConnection();
  const queue = getQueue();

  if (!connection || !queue) {
    return;
  }

  const leaderboardService = new LeaderboardService();

  resetWorker = new Worker<LeaderboardResetJob>(
    LEADERBOARD_RESET_QUEUE,
    async () => {
      await leaderboardService.resetWeeklyLeaderboards();
    },
    {
      connection,
      drainDelay: WORKER_DRAIN_DELAY_SECONDS,
      stalledInterval: WORKER_STALLED_CHECK_INTERVAL_MS,
    },
  );

  resetWorker.on("failed", (job, error) => {
    logger.warn({ error, jobId: job?.id }, "Leaderboard reset job failed");
  });

  void queue
    .upsertJobScheduler(LEADERBOARD_RESET_SCHEDULER, {
      pattern: "0 0 * * 1",
      tz: "UTC",
    })
    .catch((error) => {
      logger.warn({ error }, "Failed to register leaderboard reset scheduler");
    });
}

export async function stopLeaderboardResetWorker(): Promise<void> {
  if (resetWorker) {
    await resetWorker.close();
    resetWorker = null;
  }

  if (resetQueue) {
    await resetQueue.close();
    resetQueue = null;
  }
}
