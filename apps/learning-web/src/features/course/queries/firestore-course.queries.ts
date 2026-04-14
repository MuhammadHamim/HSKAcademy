import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ICourse, ILesson } from "@repo/types";
import {
  fetchPublishedCourseBySlug as fetchPublishedCourseBySlugFromFirestore,
  fetchPublishedCourses as fetchPublishedCoursesFromFirestore,
  fetchPublishedCoursesPage as fetchPublishedCoursesPageFromFirestore,
  type CoursesPageCursor,
  type PublishedCoursesPage,
  fetchPublishedLessonsByCourseSlug as fetchPublishedLessonsByCourseSlugFromFirestore,
} from "@/features/course/services/firestore-course.service";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

const DEFAULT_COURSE_PAGE_SIZE = 24;

type CachedValue<T> = {
  data: T;
  updatedAt: number;
};

const publishedCoursesCache = new Map<number, CachedValue<ICourse[]>>();
const publishedCoursesInflight = new Map<number, Promise<ICourse[]>>();

const publishedCoursesFirstPageCache = new Map<
  number,
  CachedValue<PublishedCoursesPage>
>();
const publishedCoursesFirstPageInflight = new Map<
  number,
  Promise<PublishedCoursesPage>
>();

const courseBySlugCache = new Map<string, CachedValue<ICourse>>();
const courseBySlugInflight = new Map<string, Promise<ICourse>>();

const lessonsByCourseSlugCache = new Map<string, CachedValue<ILesson[]>>();
const lessonsByCourseSlugInflight = new Map<string, Promise<ILesson[]>>();

function normalizePositiveInt(
  value: number | undefined,
  fallback: number,
): number {
  return Math.max(1, Math.trunc(value ?? fallback));
}

function normalizeCourseSlug(value: string): string {
  return value.trim().toLowerCase();
}

function isFresh(updatedAt: number, staleTimeMs: number): boolean {
  return Date.now() - updatedAt <= staleTimeMs;
}

function getFreshCachedValue<T>(
  cache: Map<string | number, CachedValue<T>>,
  key: string | number,
  staleTimeMs: number,
): T | undefined {
  const cached = cache.get(key);
  if (!cached) {
    return undefined;
  }

  if (!isFresh(cached.updatedAt, staleTimeMs)) {
    return undefined;
  }

  return cached.data;
}

function getCachedValue<T>(
  cache: Map<string | number, CachedValue<T>>,
  key: string | number,
): T | undefined {
  return cache.get(key)?.data;
}

function setCachedValue<T>(
  cache: Map<string | number, CachedValue<T>>,
  key: string | number,
  data: T,
): T {
  cache.set(key, {
    data,
    updatedAt: Date.now(),
  });

  return data;
}

async function fetchPublishedCoursesCached(options?: {
  limit?: number;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<ICourse[]> {
  const limitValue = normalizePositiveInt(
    options?.limit,
    DEFAULT_COURSE_PAGE_SIZE,
  );
  const staleTimeMs = options?.staleTimeMs ?? CATALOG_QUERY_STALE_TIME_MS;

  if (!options?.force) {
    const cachedEntry = publishedCoursesCache.get(limitValue);
    if (cachedEntry) {
      if (!isFresh(cachedEntry.updatedAt, staleTimeMs)) {
        const existingRefresh = publishedCoursesInflight.get(limitValue);
        if (!existingRefresh) {
          const backgroundRefresh = fetchPublishedCoursesFromFirestore({
            limit: limitValue,
          })
            .then((courses) =>
              setCachedValue(publishedCoursesCache, limitValue, courses),
            )
            .finally(() => {
              publishedCoursesInflight.delete(limitValue);
            });

          publishedCoursesInflight.set(limitValue, backgroundRefresh);
          void backgroundRefresh.catch(() => {
            // Keep stale cache on transient refresh failures.
          });
        }
      }

      return cachedEntry.data;
    }
  }

  const inflight = publishedCoursesInflight.get(limitValue);
  if (inflight) {
    return inflight;
  }

  const request = fetchPublishedCoursesFromFirestore({
    limit: limitValue,
  })
    .then((courses) =>
      setCachedValue(publishedCoursesCache, limitValue, courses),
    )
    .finally(() => {
      publishedCoursesInflight.delete(limitValue);
    });

  publishedCoursesInflight.set(limitValue, request);
  return request;
}

async function fetchPublishedCoursesFirstPageCached(options?: {
  pageSize?: number;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<PublishedCoursesPage> {
  const pageSize = normalizePositiveInt(
    options?.pageSize,
    DEFAULT_COURSE_PAGE_SIZE,
  );
  const staleTimeMs = options?.staleTimeMs ?? CATALOG_QUERY_STALE_TIME_MS;

  if (!options?.force) {
    const cachedEntry = publishedCoursesFirstPageCache.get(pageSize);
    if (cachedEntry) {
      if (!isFresh(cachedEntry.updatedAt, staleTimeMs)) {
        const existingRefresh = publishedCoursesFirstPageInflight.get(pageSize);
        if (!existingRefresh) {
          const backgroundRefresh = fetchPublishedCoursesPageFromFirestore({
            pageSize,
            cursor: null,
          })
            .then((page) =>
              setCachedValue(publishedCoursesFirstPageCache, pageSize, page),
            )
            .finally(() => {
              publishedCoursesFirstPageInflight.delete(pageSize);
            });

          publishedCoursesFirstPageInflight.set(pageSize, backgroundRefresh);
          void backgroundRefresh.catch(() => {
            // Keep stale cache on transient refresh failures.
          });
        }
      }

      return cachedEntry.data;
    }
  }

  const inflight = publishedCoursesFirstPageInflight.get(pageSize);
  if (inflight) {
    return inflight;
  }

  const request = fetchPublishedCoursesPageFromFirestore({
    pageSize,
    cursor: null,
  })
    .then((page) =>
      setCachedValue(publishedCoursesFirstPageCache, pageSize, page),
    )
    .finally(() => {
      publishedCoursesFirstPageInflight.delete(pageSize);
    });

  publishedCoursesFirstPageInflight.set(pageSize, request);
  return request;
}

async function fetchCourseBySlugCached(options: {
  courseSlug: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<ICourse> {
  const normalizedCourseSlug = normalizeCourseSlug(options.courseSlug);
  const staleTimeMs = options.staleTimeMs ?? CATALOG_QUERY_STALE_TIME_MS;

  if (!normalizedCourseSlug) {
    throw new Error("Course slug is required.");
  }

  if (!options.force) {
    const cachedEntry = courseBySlugCache.get(normalizedCourseSlug);
    if (cachedEntry) {
      if (!isFresh(cachedEntry.updatedAt, staleTimeMs)) {
        const existingRefresh = courseBySlugInflight.get(normalizedCourseSlug);
        if (!existingRefresh) {
          const backgroundRefresh = fetchPublishedCourseBySlugFromFirestore(
            normalizedCourseSlug,
          )
            .then((course) =>
              setCachedValue(courseBySlugCache, normalizedCourseSlug, course),
            )
            .finally(() => {
              courseBySlugInflight.delete(normalizedCourseSlug);
            });

          courseBySlugInflight.set(normalizedCourseSlug, backgroundRefresh);
          void backgroundRefresh.catch(() => {
            // Keep stale cache on transient refresh failures.
          });
        }
      }

      return cachedEntry.data;
    }
  }

  const inflight = courseBySlugInflight.get(normalizedCourseSlug);
  if (inflight) {
    return inflight;
  }

  const request = fetchPublishedCourseBySlugFromFirestore(normalizedCourseSlug)
    .then((course) =>
      setCachedValue(courseBySlugCache, normalizedCourseSlug, course),
    )
    .finally(() => {
      courseBySlugInflight.delete(normalizedCourseSlug);
    });

  courseBySlugInflight.set(normalizedCourseSlug, request);
  return request;
}

async function fetchCourseLessonsBySlugCached(options: {
  courseSlug: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<ILesson[]> {
  const normalizedCourseSlug = normalizeCourseSlug(options.courseSlug);
  const staleTimeMs = options.staleTimeMs ?? CATALOG_QUERY_STALE_TIME_MS;

  if (!normalizedCourseSlug) {
    throw new Error("Course slug is required.");
  }

  if (!options.force) {
    const cachedEntry = lessonsByCourseSlugCache.get(normalizedCourseSlug);
    if (cachedEntry) {
      if (!isFresh(cachedEntry.updatedAt, staleTimeMs)) {
        const existingRefresh =
          lessonsByCourseSlugInflight.get(normalizedCourseSlug);
        if (!existingRefresh) {
          const backgroundRefresh =
            fetchPublishedLessonsByCourseSlugFromFirestore(normalizedCourseSlug)
              .then((lessons) =>
                setCachedValue(
                  lessonsByCourseSlugCache,
                  normalizedCourseSlug,
                  lessons,
                ),
              )
              .finally(() => {
                lessonsByCourseSlugInflight.delete(normalizedCourseSlug);
              });

          lessonsByCourseSlugInflight.set(
            normalizedCourseSlug,
            backgroundRefresh,
          );
          void backgroundRefresh.catch(() => {
            // Keep stale cache on transient refresh failures.
          });
        }
      }

      return cachedEntry.data;
    }
  }

  const inflight = lessonsByCourseSlugInflight.get(normalizedCourseSlug);
  if (inflight) {
    return inflight;
  }

  const request = fetchPublishedLessonsByCourseSlugFromFirestore(
    normalizedCourseSlug,
  )
    .then((lessons) =>
      setCachedValue(lessonsByCourseSlugCache, normalizedCourseSlug, lessons),
    )
    .finally(() => {
      lessonsByCourseSlugInflight.delete(normalizedCourseSlug);
    });

  lessonsByCourseSlugInflight.set(normalizedCourseSlug, request);
  return request;
}

export const firestoreCourseQueryKeys = {
  publishedCourses: (limitValue: number) =>
    ["firestore-courses", "published", { limit: limitValue }] as const,
  publishedCoursesInfinite: (pageSize: number) =>
    ["firestore-courses", "published", "infinite", { pageSize }] as const,
  courseBySlug: (courseSlug: string) =>
    ["firestore-course", courseSlug] as const,
  courseLessonsBySlug: (courseSlug: string) =>
    ["firestore-course-lessons", courseSlug] as const,
};

export async function preloadPublishedCourses(options?: {
  limit?: number;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<ICourse[]> {
  return fetchPublishedCoursesCached(options);
}

export async function preloadPublishedCoursesFirstPage(options?: {
  pageSize?: number;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<PublishedCoursesPage> {
  return fetchPublishedCoursesFirstPageCached(options);
}

export async function preloadCourseBySlug(options: {
  courseSlug: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<ICourse> {
  return fetchCourseBySlugCached(options);
}

export async function preloadCourseLessonsBySlug(options: {
  courseSlug: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<ILesson[]> {
  return fetchCourseLessonsBySlugCached(options);
}

export async function preloadCourseBundle(options: {
  courseSlug: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<{ course: ICourse; lessons: ILesson[] }> {
  const [course, lessons] = await Promise.all([
    fetchCourseBySlugCached(options),
    fetchCourseLessonsBySlugCached(options),
  ]);

  return { course, lessons };
}

export function publishedCoursesQueryOptions(options?: { limit?: number }) {
  const limitValue = normalizePositiveInt(
    options?.limit,
    DEFAULT_COURSE_PAGE_SIZE,
  );

  return {
    queryKey: firestoreCourseQueryKeys.publishedCourses(limitValue),
    queryFn: () => fetchPublishedCoursesCached({ limit: limitValue }),
  };
}

type PublishedCoursesQueryResult = {
  data: ICourse[] | undefined;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => Promise<void>;
};

export function usePublishedCoursesQuery(options?: {
  limit?: number;
  enabled?: boolean;
  staleTimeMs?: number;
  initialData?: ICourse[];
}): PublishedCoursesQueryResult {
  const limitValue = normalizePositiveInt(
    options?.limit,
    DEFAULT_COURSE_PAGE_SIZE,
  );
  const enabled = options?.enabled ?? true;
  const staleTimeMs = options?.staleTimeMs ?? CATALOG_QUERY_STALE_TIME_MS;
  const [data, setData] = useState<ICourse[] | undefined>(() => {
    if (options?.initialData && options.initialData.length > 0) {
      return setCachedValue(
        publishedCoursesCache,
        limitValue,
        options.initialData,
      );
    }

    return (
      getFreshCachedValue(publishedCoursesCache, limitValue, staleTimeMs) ??
      getCachedValue(publishedCoursesCache, limitValue)
    );
  });
  const [isPending, setIsPending] = useState(() => enabled && !Boolean(data));
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const runFetch = useCallback(
    async (force: boolean) => {
      if (!enabled) {
        return;
      }

      setIsFetching(true);
      setError(null);
      if (!data) {
        setIsPending(true);
      }

      try {
        const courses = await fetchPublishedCoursesCached({
          limit: limitValue,
          staleTimeMs,
          force,
        });
        setData(courses);
      } catch (caughtError) {
        setError(caughtError);
      } finally {
        setIsFetching(false);
        setIsPending(false);
      }
    },
    [data, enabled, limitValue, staleTimeMs],
  );

  useEffect(() => {
    if (!enabled) {
      setIsPending(false);
      return;
    }

    const cached = getFreshCachedValue(
      publishedCoursesCache,
      limitValue,
      staleTimeMs,
    );
    if (cached) {
      setData(cached);
      setIsPending(false);
      setError(null);
      return;
    }

    void runFetch(false);
  }, [enabled, limitValue, runFetch, staleTimeMs]);

  return {
    data,
    isPending,
    isFetching,
    isError: Boolean(error),
    error,
    refetch: () => runFetch(true),
  };
}

export function publishedCoursesInfiniteQueryOptions(options?: {
  pageSize?: number;
}) {
  const pageSize = normalizePositiveInt(
    options?.pageSize,
    DEFAULT_COURSE_PAGE_SIZE,
  );

  return {
    queryKey: firestoreCourseQueryKeys.publishedCoursesInfinite(pageSize),
    queryFn: ({ pageParam }: { pageParam: CoursesPageCursor }) =>
      fetchPublishedCoursesPageFromFirestore({
        pageSize,
        cursor: pageParam,
      }),
    initialPageParam: null as CoursesPageCursor,
    getNextPageParam: (lastPage: PublishedCoursesPage): CoursesPageCursor =>
      lastPage.nextCursor,
  };
}

type PublishedCoursesInfiniteData = {
  pages: PublishedCoursesPage[];
};

export function usePublishedCoursesInfiniteQuery(options?: {
  pageSize?: number;
  enabled?: boolean;
  staleTimeMs?: number;
}) {
  const pageSize = normalizePositiveInt(
    options?.pageSize,
    DEFAULT_COURSE_PAGE_SIZE,
  );
  const enabled = options?.enabled ?? true;
  const staleTimeMs = options?.staleTimeMs ?? CATALOG_QUERY_STALE_TIME_MS;
  const [pages, setPages] = useState<PublishedCoursesPage[]>(() => {
    const cached =
      getFreshCachedValue(
        publishedCoursesFirstPageCache,
        pageSize,
        staleTimeMs,
      ) ?? getCachedValue(publishedCoursesFirstPageCache, pageSize);

    return cached ? [cached] : [];
  });
  const [isPending, setIsPending] = useState(
    () => enabled && pages.length === 0,
  );
  const [isFetchingFirstPage, setIsFetchingFirstPage] = useState(false);
  const [isFetchingNextPage, setIsFetchingNextPage] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pagesRef = useRef<PublishedCoursesPage[]>(pages);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  const fetchFirstPage = useCallback(
    async (force: boolean) => {
      if (!enabled) {
        return;
      }

      setIsFetchingFirstPage(true);
      setError(null);

      try {
        const firstPage = await fetchPublishedCoursesFirstPageCached({
          pageSize,
          staleTimeMs,
          force,
        });
        setPages([firstPage]);
      } catch (caughtError) {
        setError(caughtError);
      } finally {
        setIsFetchingFirstPage(false);
        setIsPending(false);
      }
    },
    [enabled, pageSize, staleTimeMs],
  );

  const fetchNextPage = useCallback(async () => {
    if (!enabled || isFetchingNextPage) {
      return;
    }

    const currentPages = pagesRef.current;
    const lastPage = currentPages[currentPages.length - 1];
    const cursor = lastPage?.nextCursor;
    if (!cursor) {
      return;
    }

    setIsFetchingNextPage(true);
    setError(null);

    try {
      const nextPage = await fetchPublishedCoursesPageFromFirestore({
        pageSize,
        cursor,
      });

      setPages((previousPages) => {
        const latestCursor =
          previousPages[previousPages.length - 1]?.nextCursor;
        if (
          !latestCursor ||
          latestCursor.id !== cursor.id ||
          latestCursor.order !== cursor.order
        ) {
          return previousPages;
        }

        return [...previousPages, nextPage];
      });
    } catch (caughtError) {
      setError(caughtError);
    } finally {
      setIsFetchingNextPage(false);
    }
  }, [enabled, isFetchingNextPage, pageSize]);

  const refetch = useCallback(async () => {
    await fetchFirstPage(true);
  }, [fetchFirstPage]);

  useEffect(() => {
    if (!enabled) {
      setIsPending(false);
      return;
    }

    const cached = getFreshCachedValue(
      publishedCoursesFirstPageCache,
      pageSize,
      staleTimeMs,
    );
    if (cached) {
      setPages([cached]);
      setIsPending(false);
      setError(null);
      return;
    }

    void fetchFirstPage(false);
  }, [enabled, fetchFirstPage, pageSize, staleTimeMs]);

  const data = useMemo<PublishedCoursesInfiniteData | undefined>(() => {
    if (pages.length === 0) {
      return undefined;
    }

    return { pages };
  }, [pages]);

  const hasNextPage = Boolean(pages[pages.length - 1]?.nextCursor);

  return {
    data,
    isPending,
    isError: Boolean(error),
    error,
    hasNextPage,
    isFetching: isFetchingFirstPage || isFetchingNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  };
}

export function courseBySlugFirestoreQueryOptions(courseSlug: string) {
  const normalizedCourseSlug = normalizeCourseSlug(courseSlug);

  return {
    queryKey: firestoreCourseQueryKeys.courseBySlug(courseSlug),
    queryFn: () =>
      fetchCourseBySlugCached({
        courseSlug: normalizedCourseSlug,
      }),
  };
}

export function courseLessonsBySlugFirestoreQueryOptions(courseSlug: string) {
  const normalizedCourseSlug = normalizeCourseSlug(courseSlug);

  return {
    queryKey: firestoreCourseQueryKeys.courseLessonsBySlug(courseSlug),
    queryFn: () =>
      fetchCourseLessonsBySlugCached({
        courseSlug: normalizedCourseSlug,
      }),
  };
}
