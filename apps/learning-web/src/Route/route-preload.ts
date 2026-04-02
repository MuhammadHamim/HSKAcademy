import {
  courseBySlugQueryOptions,
  courseLessonsQueryOptions,
  coursesQueryOptions,
  lessonCharactersQueryOptions,
  lessonExercisesQueryOptions,
  lessonGrammarQueryOptions,
  lessonReadingsQueryOptions,
  lessonVocabularyQueryOptions,
} from "@repo/queries";
import { queryClient } from "@/lib/query-client";
import {
  CATALOG_QUERY_STALE_TIME_MS,
  LESSON_CONTENT_QUERY_STALE_TIME_MS,
} from "@/lib/queryStaleTimes";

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
      await queryClient.ensureQueryData({
        ...coursesQueryOptions({ sort: "order" }),
        staleTime: CATALOG_QUERY_STALE_TIME_MS,
      });
      return;
    }

    const [course, lessons] = await Promise.all([
      queryClient.ensureQueryData({
        ...courseBySlugQueryOptions(parsedPath.courseSlug),
        staleTime: CATALOG_QUERY_STALE_TIME_MS,
      }),
      queryClient.ensureQueryData({
        ...courseLessonsQueryOptions(parsedPath.courseSlug),
        staleTime: CATALOG_QUERY_STALE_TIME_MS,
      }),
    ]);

    if (!course || !lessons || parsedPath.kind !== "lesson") {
      return;
    }

    const lesson = lessons.find(
      (item) => item.order === parsedPath.lessonOrder,
    );
    if (!lesson) {
      return;
    }

    await Promise.all([
      queryClient.ensureQueryData({
        ...lessonVocabularyQueryOptions(lesson._id),
        staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      }),
      queryClient.ensureQueryData({
        ...lessonExercisesQueryOptions(lesson._id),
        staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      }),
    ]);

    void queryClient.prefetchQuery({
      ...lessonReadingsQueryOptions(lesson._id),
      staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    });
    void queryClient.prefetchQuery({
      ...lessonGrammarQueryOptions(lesson._id),
      staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    });
    void queryClient.prefetchQuery({
      ...lessonCharactersQueryOptions(lesson._id),
      staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    });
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
