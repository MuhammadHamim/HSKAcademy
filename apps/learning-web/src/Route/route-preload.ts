import {
  courseBySlugQueryOptions,
  coursesInfiniteQueryOptions,
  courseLessonsQueryOptions,
  coursesQueryOptions,
  lessonBootstrapQueryOptions,
} from "@repo/queries";
import { queryClient } from "@/lib/query-client";
import {
  CATALOG_QUERY_STALE_TIME_MS,
  LESSON_CONTENT_QUERY_STALE_TIME_MS,
} from "@/lib/queryStaleTimes";

const LEARNER_COURSE_FIELDS =
  "slug,level,titleZh,titleEn,titlePinyin,isPublished,order";
const LEARNER_COURSE_PAGE_LESSON_FIELDS =
  "_id,order,type,titleEn,titleZh,titlePinyin";

type LearningRoutePreloader = {
  key: string;
  match: (path: string) => boolean;
  preload: () => Promise<unknown>;
};

type ParsedLearningPath =
  | { kind: "catalog" }
  | { kind: "course"; courseSlug: string }
  | { kind: "lesson"; courseSlug: string; lessonOrder: number };

const loadedModulePreloads = new Set<string>();
const loadedDataPreloads = new Set<string>();

const LEARNING_ROUTE_PRELOADERS: LearningRoutePreloader[] = [
  {
    key: "home",
    match: (path) => path === "/",
    preload: () => import("@/pages/HomePage"),
  },
  {
    key: "courses",
    match: (path) => path === "/courses",
    preload: () => import("@/pages/CoursesPage"),
  },
  {
    key: "course",
    match: (path) => path.startsWith("/course/") && !path.includes("/lesson/"),
    preload: () => import("@/pages/CoursePage"),
  },
  {
    key: "lesson",
    match: (path) => path.startsWith("/course/") && path.includes("/lesson/"),
    preload: () => import("@/pages/LessonPage"),
  },
  {
    key: "profile",
    match: (path) => path === "/profile",
    preload: () => import("@/pages/ProfilePage"),
  },
  {
    key: "login",
    match: (path) => path === "/login",
    preload: () => import("@/pages/LoginPage"),
  },
  {
    key: "register",
    match: (path) => path === "/register",
    preload: () => import("@/pages/RegisterPage"),
  },
];

function parseLearningPath(path: string): ParsedLearningPath | null {
  if (path === "/" || path === "/courses") {
    return { kind: "catalog" };
  }

  const lessonMatch = path.match(/^\/course\/([^/]+)\/lesson\/(\d+)$/i);
  if (lessonMatch) {
    const lessonOrder = Number(lessonMatch[2]);
    if (Number.isFinite(lessonOrder) && lessonOrder > 0) {
      return {
        kind: "lesson",
        courseSlug: lessonMatch[1] ?? "",
        lessonOrder,
      };
    }
    return null;
  }

  const courseMatch = path.match(/^\/course\/([^/]+)$/i);
  if (courseMatch) {
    return {
      kind: "course",
      courseSlug: courseMatch[1] ?? "",
    };
  }

  return null;
}

async function preloadLearningRouteData(
  path: string,
  parsedPath: ParsedLearningPath,
) {
  if (loadedDataPreloads.has(path)) {
    return;
  }

  loadedDataPreloads.add(path);

  try {
    if (parsedPath.kind === "catalog") {
      await Promise.all([
        queryClient.ensureQueryData({
          ...coursesQueryOptions({
            sort: "order",
            isPublished: true,
            pagination: "cursor",
            limit: 8,
            fields: LEARNER_COURSE_FIELDS,
          }),
          staleTime: CATALOG_QUERY_STALE_TIME_MS,
        }),
        queryClient.prefetchInfiniteQuery(
          coursesInfiniteQueryOptions(
            {
              sort: "order",
              isPublished: true,
              pagination: "cursor",
              fields: LEARNER_COURSE_FIELDS,
            },
            {
              limit: 24,
              staleTime: CATALOG_QUERY_STALE_TIME_MS,
            },
          ),
        ),
      ]);
      return;
    }

    if (parsedPath.kind === "lesson") {
      await queryClient.prefetchQuery({
        ...lessonBootstrapQueryOptions(
          parsedPath.courseSlug,
          parsedPath.lessonOrder,
          {
            include: "entry",
          },
        ),
        staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });
      return;
    }

    const lessonQueryParams =
      parsedPath.kind === "course"
        ? {
            fields: LEARNER_COURSE_PAGE_LESSON_FIELDS,
          }
        : undefined;

    const [course, lessons] = await Promise.all([
      queryClient.ensureQueryData({
        ...courseBySlugQueryOptions(parsedPath.courseSlug),
        staleTime: CATALOG_QUERY_STALE_TIME_MS,
      }),
      queryClient.ensureQueryData({
        ...courseLessonsQueryOptions(parsedPath.courseSlug, lessonQueryParams),
        staleTime: CATALOG_QUERY_STALE_TIME_MS,
      }),
    ]);

    // Route-hover preload stays lightweight: module + catalog context only.
    // Lesson content is loaded in the route loader and tab-level prefetch flow.
  } catch {
    loadedDataPreloads.delete(path);
  }
}

export function preloadLearningRoute(to: string): void {
  if (typeof window === "undefined") {
    return;
  }

  const path = (to.split("?")[0] ?? to).trim();
  if (!path) {
    return;
  }

  const targetPreloader = LEARNING_ROUTE_PRELOADERS.find((item) =>
    item.match(path),
  );

  if (targetPreloader && !loadedModulePreloads.has(targetPreloader.key)) {
    loadedModulePreloads.add(targetPreloader.key);
    void targetPreloader.preload().catch(() => {
      loadedModulePreloads.delete(targetPreloader.key);
    });
  }

  const parsedPath = parseLearningPath(path);
  if (!parsedPath) {
    return;
  }

  void preloadLearningRouteData(path, parsedPath);
}
