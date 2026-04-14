import {
  fetchLessonBootstrapFromFirestore,
  type FirestoreLessonBootstrapIncludeMode,
  type FirestoreLessonBootstrapPayload,
} from "@/features/lesson/services/firestore-lesson-bootstrap.service";
import { LESSON_CONTENT_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

type CachedValue<T> = {
  data: T;
  updatedAt: number;
};

const lessonBootstrapCache = new Map<
  string,
  CachedValue<FirestoreLessonBootstrapPayload>
>();
const lessonBootstrapInflight = new Map<
  string,
  Promise<FirestoreLessonBootstrapPayload>
>();

function normalizeIncludeMode(
  include: FirestoreLessonBootstrapIncludeMode | undefined,
): FirestoreLessonBootstrapIncludeMode {
  return include === "entry" ? "entry" : "all";
}

function normalizeCourseSlug(courseSlug: string): string {
  return courseSlug.trim().toLowerCase();
}

function normalizeLessonOrder(lessonOrder: number): number {
  return Math.max(1, Math.trunc(lessonOrder));
}

function getBootstrapCacheKey(options: {
  courseSlug: string;
  lessonOrder: number;
  include: FirestoreLessonBootstrapIncludeMode;
}): string {
  return `${options.courseSlug}::${options.lessonOrder}::${options.include}`;
}

function isFresh(updatedAt: number, staleTimeMs: number): boolean {
  return Date.now() - updatedAt <= staleTimeMs;
}

export const firestoreLessonBootstrapQueryKeys = {
  lessonBootstrap: (
    courseSlug: string,
    lessonOrder: number,
    include: FirestoreLessonBootstrapIncludeMode,
  ) =>
    ["firestore-lesson-bootstrap", courseSlug, lessonOrder, include] as const,
};

export async function preloadLessonBootstrap(options: {
  courseSlug: string;
  lessonOrder: number;
  include?: FirestoreLessonBootstrapIncludeMode;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<FirestoreLessonBootstrapPayload> {
  const include = normalizeIncludeMode(options.include);
  const normalizedCourseSlug = normalizeCourseSlug(options.courseSlug);
  const normalizedLessonOrder = normalizeLessonOrder(options.lessonOrder);
  const staleTimeMs = options.staleTimeMs ?? LESSON_CONTENT_QUERY_STALE_TIME_MS;
  const cacheKey = getBootstrapCacheKey({
    courseSlug: normalizedCourseSlug,
    lessonOrder: normalizedLessonOrder,
    include,
  });

  if (!options.force) {
    const cached = lessonBootstrapCache.get(cacheKey);
    if (cached) {
      if (!isFresh(cached.updatedAt, staleTimeMs)) {
        const existingRefresh = lessonBootstrapInflight.get(cacheKey);
        if (!existingRefresh) {
          const backgroundRefresh = fetchLessonBootstrapFromFirestore(
            normalizedCourseSlug,
            normalizedLessonOrder,
            {
              include,
            },
          )
            .then((payload) => {
              lessonBootstrapCache.set(cacheKey, {
                data: payload,
                updatedAt: Date.now(),
              });

              return payload;
            })
            .finally(() => {
              lessonBootstrapInflight.delete(cacheKey);
            });

          lessonBootstrapInflight.set(cacheKey, backgroundRefresh);
          void backgroundRefresh.catch(() => {
            // Keep stale payload when refresh fails temporarily.
          });
        }
      }

      return cached.data;
    }
  }

  const inflight = lessonBootstrapInflight.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const request = fetchLessonBootstrapFromFirestore(
    normalizedCourseSlug,
    normalizedLessonOrder,
    {
      include,
    },
  )
    .then((payload) => {
      lessonBootstrapCache.set(cacheKey, {
        data: payload,
        updatedAt: Date.now(),
      });

      return payload;
    })
    .finally(() => {
      lessonBootstrapInflight.delete(cacheKey);
    });

  lessonBootstrapInflight.set(cacheKey, request);
  return request;
}

export function lessonBootstrapFirestoreQueryOptions(
  courseSlug: string,
  lessonOrder: number,
  options?: { include?: FirestoreLessonBootstrapIncludeMode },
) {
  const include = normalizeIncludeMode(options?.include);

  return {
    queryKey: firestoreLessonBootstrapQueryKeys.lessonBootstrap(
      courseSlug,
      lessonOrder,
      include,
    ),
    queryFn: () =>
      preloadLessonBootstrap({
        courseSlug,
        lessonOrder,
        include,
      }),
  };
}
