import type { ICourse, ILesson, ImportContentType } from "@repo/types";
import { importAdminLessonContentData } from "@/features/content/services/admin-import-export-data.service";

export type BulkExecutionMode = "sequential" | "parallel";

export type CourseBulkLessonItems<TItem> = {
  lessonOrder: number;
  items: TItem[];
};

export type CourseBulkImportProgress = {
  totalLessons: number;
  totalChunks: number;
  totalItems: number;
  completedLessons: number;
  completedChunks: number;
  completedItems: number;
  inserted: number;
  updated: number;
  itemErrors: number;
  failedRequests: number;
  activeLessonOrder?: number;
};

export type CourseBulkImportError = {
  lessonOrder: number;
  chunkIndex: number;
  message: string;
};

export type CourseBulkImportResult = CourseBulkImportProgress & {
  errors: CourseBulkImportError[];
};

type CourseBulkImportOptions<TItem> = {
  contentType: Extract<ImportContentType, "vocabulary" | "grammar" | "reading">;
  course: Pick<ICourse, "slug">;
  lessonItems: Array<CourseBulkLessonItems<TItem>>;
  batchSize: number;
  executionMode: BulkExecutionMode;
  maxParallelLessons: number;
  accessToken?: string;
  onProgress?: (progress: CourseBulkImportProgress) => void;
};

type LessonChunkPlan<TItem> = {
  lessonOrder: number;
  chunks: TItem[][];
};

const OPTIONAL_EMPTY_STRING_FIELD_KEYS = new Set([
  "reading",
  "audioUrl",
  "listeningUrl",
  "textAudio",
]);

function chunkItems<TItem>(items: TItem[], chunkSize: number) {
  const chunks: TItem[][] = [];

  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }

  return chunks;
}

function normalizePositiveInteger(value: number, fallback: number) {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  const normalized = Math.trunc(value);
  if (normalized < 1) {
    return fallback;
  }

  return normalized;
}

function sanitizeOptionalFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeOptionalFields(entry));
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const cleaned: Record<string, unknown> = {};

  for (const [key, rawNested] of Object.entries(value)) {
    const nested = sanitizeOptionalFields(rawNested);

    if (
      OPTIONAL_EMPTY_STRING_FIELD_KEYS.has(key) &&
      typeof nested === "string" &&
      nested.trim().length === 0
    ) {
      continue;
    }

    cleaned[key] = nested;
  }

  return cleaned;
}

function sanitizeImportChunkItems<TItem>(items: TItem[]) {
  return items.map((item) => sanitizeOptionalFields(item) as TItem);
}

function createInitialProgress<TItem>(
  lessonPlans: Array<LessonChunkPlan<TItem>>,
): CourseBulkImportProgress {
  const totalItems = lessonPlans.reduce(
    (sum, plan) =>
      sum + plan.chunks.reduce((chunkSum, chunk) => chunkSum + chunk.length, 0),
    0,
  );

  const totalChunks = lessonPlans.reduce(
    (sum, plan) => sum + plan.chunks.length,
    0,
  );

  return {
    totalLessons: lessonPlans.length,
    totalChunks,
    totalItems,
    completedLessons: 0,
    completedChunks: 0,
    completedItems: 0,
    inserted: 0,
    updated: 0,
    itemErrors: 0,
    failedRequests: 0,
    activeLessonOrder: undefined,
  };
}

function progressSnapshot(
  progress: CourseBulkImportProgress,
): CourseBulkImportProgress {
  return {
    ...progress,
  };
}

async function runWithConcurrencyLimit<TItem>(
  items: TItem[],
  workerCount: number,
  worker: (item: TItem) => Promise<void>,
) {
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const current = items[cursor];
      cursor += 1;

      if (!current) {
        continue;
      }

      await worker(current);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
}

export function findMissingLessonOrders(
  lessons: Array<Pick<ILesson, "order">>,
  requestedLessonOrders: number[],
) {
  const knownOrders = new Set(
    lessons
      .map((lesson) => lesson.order)
      .filter((order) => Number.isFinite(order) && order > 0)
      .map((order) => Math.trunc(order)),
  );

  return Array.from(
    new Set(
      requestedLessonOrders
        .filter((order) => Number.isFinite(order) && order > 0)
        .map((order) => Math.trunc(order))
        .filter((order) => !knownOrders.has(order)),
    ),
  ).sort((left, right) => left - right);
}

export function formatCourseBulkImportProgress(
  label: string,
  progress: CourseBulkImportProgress,
) {
  const parts = [
    `${label} upload in progress`,
    `${progress.completedLessons}/${progress.totalLessons} lessons`,
    `${progress.completedChunks}/${progress.totalChunks} requests`,
    `${progress.completedItems}/${progress.totalItems} items`,
  ];

  if (progress.activeLessonOrder) {
    parts.push(`L${progress.activeLessonOrder} active`);
  }

  if (progress.failedRequests > 0) {
    parts.push(`${progress.failedRequests} request failures`);
  }

  if (progress.itemErrors > 0) {
    parts.push(`${progress.itemErrors} item errors`);
  }

  return parts.join(" • ");
}

export function formatCourseBulkImportSummary(result: CourseBulkImportResult) {
  const parts = [
    `${result.completedLessons}/${result.totalLessons} lessons`,
    `${result.completedItems}/${result.totalItems} items`,
    `${result.inserted} inserted`,
    `${result.updated} updated`,
  ];

  if (result.itemErrors > 0) {
    parts.push(`${result.itemErrors} item errors`);
  }

  if (result.failedRequests > 0) {
    parts.push(`${result.failedRequests} request failures`);
  }

  return parts.join(" • ");
}

export async function runCourseBulkImport<TItem>(
  options: CourseBulkImportOptions<TItem>,
): Promise<CourseBulkImportResult> {
  const normalizedBatchSize = normalizePositiveInteger(options.batchSize, 50);
  const normalizedParallelism = normalizePositiveInteger(
    options.maxParallelLessons,
    2,
  );

  const lessonPlans: Array<LessonChunkPlan<TItem>> = options.lessonItems
    .map((entry) => ({
      lessonOrder: Math.trunc(entry.lessonOrder),
      chunks: chunkItems(entry.items, normalizedBatchSize),
    }))
    .filter((entry) => entry.chunks.length > 0)
    .sort((left, right) => left.lessonOrder - right.lessonOrder);

  const progress = createInitialProgress(lessonPlans);
  const errors: CourseBulkImportError[] = [];

  const emitProgress = () => {
    options.onProgress?.(progressSnapshot(progress));
  };

  emitProgress();

  const processLesson = async (plan: LessonChunkPlan<TItem>) => {
    progress.activeLessonOrder = plan.lessonOrder;
    emitProgress();

    for (let chunkIndex = 0; chunkIndex < plan.chunks.length; chunkIndex += 1) {
      const chunk = plan.chunks[chunkIndex];
      if (!chunk) {
        continue;
      }

      try {
        const sanitizedChunk = sanitizeImportChunkItems(chunk);

        const result = await importAdminLessonContentData(
          options.contentType,
          {
            schemaVersion: 1,
            courseSlug: options.course.slug,
            lessonOrder: plan.lessonOrder,
            contentType: options.contentType,
            dryRun: false,
            items: sanitizedChunk,
          },
          options.accessToken,
        );

        progress.inserted += result.inserted;
        progress.updated += result.updated;
        progress.itemErrors += result.errors.length;

        for (const itemError of result.errors) {
          const localIndex = Number.isFinite(itemError.index)
            ? Math.trunc(itemError.index)
            : 0;
          errors.push({
            lessonOrder: plan.lessonOrder,
            chunkIndex: chunkIndex + 1,
            message: `item ${localIndex + 1}: ${itemError.message}`,
          });
        }
      } catch (error) {
        progress.failedRequests += 1;
        errors.push({
          lessonOrder: plan.lessonOrder,
          chunkIndex: chunkIndex + 1,
          message:
            error instanceof Error
              ? error.message
              : "Bulk import request failed",
        });
      } finally {
        progress.completedChunks += 1;
        progress.completedItems += chunk.length;
        emitProgress();
      }
    }

    progress.completedLessons += 1;
    emitProgress();
  };

  if (options.executionMode === "parallel") {
    const workerCount = Math.min(
      normalizedParallelism,
      lessonPlans.length || 1,
    );
    await runWithConcurrencyLimit(lessonPlans, workerCount, processLesson);
  } else {
    for (const lessonPlan of lessonPlans) {
      await processLesson(lessonPlan);
    }
  }

  progress.activeLessonOrder = undefined;
  emitProgress();

  return {
    ...progress,
    errors,
  };
}
