import { Queue, Worker } from "bullmq";
import { injectable } from "tsyringe";
import { UserStatsModel } from "@/app/modules/user-stats/user-stats.model.js";
import { getBullMqConnection } from "@/lib/queues/bullmq.connection.js";
import logger from "@/lib/logger.js";
import { hGetAll, hIncrBy, hSetMany } from "@/lib/redis/redis.helper.js";
import { namespacedRedisKey } from "@/lib/redis/redis.keys.js";

export type ProgressRealtimeDelta = {
  userId: string;
  xp?: number;
  wordsLearned?: number;
  level?: number;
  quizzesDone?: number;
  activeDate?: string;
};

type UserProgressHash = {
  xp: string;
  wordsLearned: string;
  level: string;
  quizzesDone: string;
};

type UserStreakHash = {
  current: string;
  longest: string;
  lastActiveDate: string;
};

type ProgressSyncJobPayload = {
  userId: string;
};

const PROGRESS_SYNC_QUEUE = "progress-write-through";
const PROGRESS_SYNC_JOB_NAME = "persist-user-progress";
const PROGRESS_FLUSH_JOB_NAME = "flush-progress-cache";

let progressQueue: Queue<ProgressSyncJobPayload> | null = null;
let progressWorker: Worker<ProgressSyncJobPayload> | null = null;

function progressKey(userId: string): string {
  return namespacedRedisKey("user", userId, "progress");
}

function streakKey(userId: string): string {
  return namespacedRedisKey("user", userId, "streak");
}

function normalizeDay(input?: string): string {
  if (!input) {
    return new Date().toISOString().slice(0, 10);
  }

  return input.slice(0, 10);
}

function toNumber(value: string | undefined, fallback = 0): number {
  const parsed = Number(value ?? "");
  return Number.isFinite(parsed) ? parsed : fallback;
}

function dayDiff(previousDay: string, nextDay: string): number {
  const prev = Date.parse(`${previousDay}T00:00:00.000Z`);
  const next = Date.parse(`${nextDay}T00:00:00.000Z`);

  if (!Number.isFinite(prev) || !Number.isFinite(next)) {
    return 0;
  }

  return Math.round((next - prev) / 86_400_000);
}

function getQueue(): Queue<ProgressSyncJobPayload> | null {
  if (progressQueue) {
    return progressQueue;
  }

  const connection = getBullMqConnection();
  if (!connection) {
    return null;
  }

  progressQueue = new Queue<ProgressSyncJobPayload>(PROGRESS_SYNC_QUEUE, {
    connection,
    defaultJobOptions: {
      removeOnComplete: 1000,
      removeOnFail: 1000,
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 500,
      },
    },
  });

  return progressQueue;
}

async function persistUserStatsFromRedis(userId: string): Promise<void> {
  const [progress, streak] = await Promise.all([
    hGetAll<UserProgressHash>(progressKey(userId)),
    hGetAll<UserStreakHash>(streakKey(userId)),
  ]);

  if (!progress && !streak) {
    return;
  }

  await UserStatsModel.updateOne(
    { user: userId },
    {
      $set: {
        xp: Math.max(0, toNumber(progress?.xp)),
        wordsLearned: Math.max(0, toNumber(progress?.wordsLearned)),
        level: Math.max(1, toNumber(progress?.level, 1)),
        quizzesDone: Math.max(0, toNumber(progress?.quizzesDone)),
        streak: {
          current: Math.max(0, toNumber(streak?.current)),
          longest: Math.max(0, toNumber(streak?.longest)),
          lastActiveDate: streak?.lastActiveDate,
        },
      },
      $setOnInsert: {
        user: userId,
      },
    },
    { upsert: true },
  ).exec();
}

async function flushAllProgressFromRedis(): Promise<void> {
  const connection = getBullMqConnection();
  if (!connection) {
    return;
  }

  let cursor = "0";
  const pattern = namespacedRedisKey("user", "*", "progress");
  const userIds = new Set<string>();

  try {
    do {
      const [nextCursor, keys] = await connection.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        200,
      );

      cursor = nextCursor;

      for (const key of keys) {
        const parts = key.split(":");
        const userId = parts[2];
        if (userId) {
          userIds.add(userId);
        }
      }
    } while (cursor !== "0");

    await Promise.all(
      Array.from(userIds).map((userId) => persistUserStatsFromRedis(userId)),
    );
  } catch (error) {
    logger.warn({ error }, "Failed to flush progress cache from Redis");
  }
}

export function startProgressWriteThroughWorker(): void {
  if (progressWorker) {
    return;
  }

  const connection = getBullMqConnection();
  const queue = getQueue();

  if (!connection || !queue) {
    return;
  }

  progressWorker = new Worker<ProgressSyncJobPayload>(
    PROGRESS_SYNC_QUEUE,
    async (job) => {
      if (job.name === PROGRESS_FLUSH_JOB_NAME) {
        await flushAllProgressFromRedis();
        return;
      }

      await persistUserStatsFromRedis(job.data.userId);
    },
    { connection },
  );

  progressWorker.on("failed", (job, error) => {
    logger.warn({ error, jobId: job?.id }, "Progress write-through worker job failed");
  });

  void queue
    .upsertJobScheduler(PROGRESS_FLUSH_JOB_NAME, {
      pattern: "*/5 * * * *",
      tz: "UTC",
    })
    .catch((error) => {
      logger.warn({ error }, "Failed to register progress flush scheduler");
    });
}

export async function stopProgressWriteThroughWorker(): Promise<void> {
  if (progressWorker) {
    await progressWorker.close();
    progressWorker = null;
  }

  if (progressQueue) {
    await progressQueue.close();
    progressQueue = null;
  }
}

@injectable()
export class ProgressRealtimeService {
  async writeThrough(delta: ProgressRealtimeDelta) {
    const normalizedUserId = delta.userId.trim();
    const fallback = {
      progress: {
        xp: 0,
        wordsLearned: 0,
        level: 1,
        quizzesDone: 0,
      },
      streak: {
        current: 0,
        longest: 0,
        lastActiveDate: undefined as string | undefined,
      },
    };

    try {
      const pKey = progressKey(normalizedUserId);
      const sKey = streakKey(normalizedUserId);

      if (delta.xp) {
        await hIncrBy(pKey, "xp", delta.xp);
      }

      if (delta.wordsLearned) {
        await hIncrBy(pKey, "wordsLearned", delta.wordsLearned);
      }

      if (delta.quizzesDone) {
        await hIncrBy(pKey, "quizzesDone", delta.quizzesDone);
      }

      if (typeof delta.level === "number" && Number.isFinite(delta.level)) {
        await hSetMany(pKey, { level: Math.max(1, Math.trunc(delta.level)) });
      }

      const today = normalizeDay(delta.activeDate);
      const existingStreak = await hGetAll<UserStreakHash>(sKey);

      if (!existingStreak) {
        await hSetMany(
          sKey,
          {
            current: 1,
            longest: 1,
            lastActiveDate: today,
          },
          25 * 60 * 60,
        );
      } else {
        const previousDate = normalizeDay(existingStreak.lastActiveDate);
        const diff = dayDiff(previousDate, today);
        const current = toNumber(existingStreak.current, 0);
        const longest = toNumber(existingStreak.longest, 0);

        const nextCurrent =
          diff <= 0 ? current : diff === 1 ? current + 1 : 1;
        const nextLongest = Math.max(longest, nextCurrent);

        await hSetMany(
          sKey,
          {
            current: nextCurrent,
            longest: nextLongest,
            lastActiveDate: today,
          },
          25 * 60 * 60,
        );
      }

      const queue = getQueue();
      if (queue) {
        await queue.add(PROGRESS_SYNC_JOB_NAME, {
          userId: normalizedUserId,
        });
      }

      const [progress, streak] = await Promise.all([
        hGetAll<UserProgressHash>(pKey),
        hGetAll<UserStreakHash>(sKey),
      ]);

      return {
        progress: {
          xp: Math.max(0, toNumber(progress?.xp)),
          wordsLearned: Math.max(0, toNumber(progress?.wordsLearned)),
          level: Math.max(1, toNumber(progress?.level, 1)),
          quizzesDone: Math.max(0, toNumber(progress?.quizzesDone)),
        },
        streak: {
          current: Math.max(0, toNumber(streak?.current)),
          longest: Math.max(0, toNumber(streak?.longest)),
          lastActiveDate: streak?.lastActiveDate,
        },
      };
    } catch (error) {
      logger.warn({ error, userId: normalizedUserId }, "Progress write-through failed");
      return fallback;
    }
  }
}
