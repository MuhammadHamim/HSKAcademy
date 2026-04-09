import { randomUUID } from "crypto";
import { singleton } from "tsyringe";
import AppError from "@/lib/errors/AppError.js";
import { getErrorMessage } from "@/lib/utils/errorMessage.js";
import type {
  LessonAudioGenerationJob,
  LessonAudioGenerationJobProgress,
  LessonAudioGenerationResult,
  LessonAudioGenerationRunOptions,
  LessonAudioGenerationScope,
} from "./lesson-audio.types.js";

type LessonAudioJobRunner<TPayload> = (
  payload: TPayload,
  options: LessonAudioGenerationRunOptions,
) => Promise<LessonAudioGenerationResult>;

type LessonAudioJobPayload = {
  course: string;
  lesson?: string;
  voice?: string;
  forceRegenerate?: boolean;
};

type LessonAudioJobRecord = {
  job: LessonAudioGenerationJob;
  payload: LessonAudioJobPayload;
  runner: LessonAudioJobRunner<LessonAudioJobPayload>;
};

const JOB_RETENTION_MS = 6 * 60 * 60 * 1000;
const MAX_STORED_JOBS = 300;

function createInitialProgress(): LessonAudioGenerationJobProgress {
  return {
    total: 0,
    processed: 0,
    generated: 0,
    reused: 0,
    deduplicated: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
  };
}

function isTerminalJobStatus(
  status: LessonAudioGenerationJob["status"],
): boolean {
  return status === "completed" || status === "failed";
}

function cloneJob(job: LessonAudioGenerationJob): LessonAudioGenerationJob {
  return {
    ...job,
    progress: { ...job.progress },
    result: job.result
      ? {
          ...job.result,
          failures: job.result.failures.map((failure) => ({ ...failure })),
        }
      : undefined,
  };
}

@singleton()
export class LessonAudioJobService {
  private readonly jobs = new Map<string, LessonAudioJobRecord>();
  private readonly runningJobIds = new Set<string>();

  startJob<TPayload extends LessonAudioJobPayload>(params: {
    scope: LessonAudioGenerationScope;
    payload: TPayload;
    runner: LessonAudioJobRunner<TPayload>;
  }): LessonAudioGenerationJob {
    this.pruneJobs();

    const now = new Date().toISOString();
    const jobId = randomUUID();

    const job: LessonAudioGenerationJob = {
      jobId,
      scope: params.scope,
      courseId: params.payload.course,
      ...(params.payload.lesson ? { lessonId: params.payload.lesson } : {}),
      voice: params.payload.voice,
      forceRegenerate: Boolean(params.payload.forceRegenerate),
      status: "queued",
      progress: createInitialProgress(),
      retryCount: 0,
      createdAt: now,
    };

    this.jobs.set(jobId, {
      job,
      payload: params.payload,
      runner: (jobPayload, options) =>
        params.runner(jobPayload as TPayload, options),
    });

    queueMicrotask(() => {
      void this.executeJob(jobId);
    });

    return cloneJob(job);
  }

  getJob(
    jobId: string,
    expectedScope?: LessonAudioGenerationScope,
  ): LessonAudioGenerationJob {
    const record = this.getRecordOrThrow(jobId);
    this.assertScope(record.job, expectedScope);
    return cloneJob(record.job);
  }

  retryFailed(
    jobId: string,
    expectedScope?: LessonAudioGenerationScope,
  ): LessonAudioGenerationJob {
    const record = this.getRecordOrThrow(jobId);
    this.assertScope(record.job, expectedScope);

    if (this.runningJobIds.has(jobId)) {
      throw new AppError(
        409,
        "Lesson audio generation job is already running.",
      );
    }

    if (record.job.status !== "completed") {
      throw new AppError(
        409,
        "Only completed lesson audio generation jobs can retry failed items.",
      );
    }

    const retryFailureIds =
      record.job.result?.failures.map((failure) => failure.id) ?? [];
    if (retryFailureIds.length === 0) {
      throw new AppError(
        400,
        "This lesson audio generation job has no failed items to retry.",
      );
    }

    record.job.retryCount += 1;
    record.job.status = "queued";
    record.job.error = undefined;
    record.job.result = undefined;
    record.job.completedAt = undefined;
    record.job.progress = createInitialProgress();

    queueMicrotask(() => {
      void this.executeJob(jobId, retryFailureIds);
    });

    return cloneJob(record.job);
  }

  private getRecordOrThrow(jobId: string): LessonAudioJobRecord {
    const normalizedJobId = jobId.trim();
    if (!normalizedJobId) {
      throw new AppError(400, "jobId is required.");
    }

    const record = this.jobs.get(normalizedJobId);
    if (!record) {
      throw new AppError(
        404,
        "Lesson audio generation job not found. Jobs are stored in memory and can disappear after a serverless cold start/redeploy; start a new sync.",
      );
    }

    return record;
  }

  private assertScope(
    job: LessonAudioGenerationJob,
    expectedScope?: LessonAudioGenerationScope,
  ) {
    if (!expectedScope) {
      return;
    }

    if (job.scope !== expectedScope) {
      throw new AppError(
        400,
        "jobId does not belong to this lesson audio scope.",
      );
    }
  }

  private async executeJob(jobId: string, retryFailureIds?: string[]) {
    const record = this.jobs.get(jobId);
    if (!record) {
      return;
    }

    this.runningJobIds.add(jobId);

    record.job.status = "running";
    record.job.startedAt = new Date().toISOString();
    record.job.completedAt = undefined;
    record.job.error = undefined;
    record.job.result = undefined;
    record.job.progress = createInitialProgress();

    try {
      const result = await record.runner(record.payload, {
        retryFailureIds,
        onProgress: (progress) => {
          record.job.progress = {
            total: Math.max(0, progress.total),
            processed: Math.max(0, progress.processed),
            generated: Math.max(0, progress.generated),
            reused: Math.max(0, progress.reused),
            deduplicated: Math.max(0, progress.deduplicated),
            updated: Math.max(0, progress.updated),
            skipped: Math.max(0, progress.skipped),
            failed: Math.max(0, progress.failed),
          };
        },
      });

      record.job.status = "completed";
      record.job.result = result;
      record.job.completedAt = new Date().toISOString();
      record.job.progress = {
        total: result.total,
        processed: result.total,
        generated: result.generated,
        reused: result.reused,
        deduplicated: result.deduplicated,
        updated: result.updated,
        skipped: result.skipped,
        failed: result.failed,
      };
    } catch (error) {
      record.job.status = "failed";
      record.job.completedAt = new Date().toISOString();
      record.job.error = getErrorMessage(
        error,
        "Lesson audio generation job failed.",
      );
    } finally {
      this.runningJobIds.delete(jobId);
      this.pruneJobs();
    }
  }

  private pruneJobs() {
    const now = Date.now();

    for (const [jobId, record] of this.jobs.entries()) {
      if (!isTerminalJobStatus(record.job.status)) {
        continue;
      }

      const completedAt = record.job.completedAt ?? record.job.createdAt;
      const completedAtMs = new Date(completedAt).getTime();
      if (
        Number.isFinite(completedAtMs) &&
        now - completedAtMs > JOB_RETENTION_MS &&
        !this.runningJobIds.has(jobId)
      ) {
        this.jobs.delete(jobId);
      }
    }

    if (this.jobs.size <= MAX_STORED_JOBS) {
      return;
    }

    const terminalJobs = [...this.jobs.entries()]
      .filter(([jobId, record]) => {
        return (
          isTerminalJobStatus(record.job.status) &&
          !this.runningJobIds.has(jobId)
        );
      })
      .sort((left, right) => {
        return (
          new Date(left[1].job.createdAt).getTime() -
          new Date(right[1].job.createdAt).getTime()
        );
      });

    for (const [jobId] of terminalJobs) {
      if (this.jobs.size <= MAX_STORED_JOBS) {
        break;
      }

      this.jobs.delete(jobId);
    }
  }
}
