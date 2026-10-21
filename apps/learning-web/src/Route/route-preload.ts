import {
  preloadCourseBundle,
  preloadPublishedCourses,
  preloadPublishedCoursesFirstPage,
} from "@/features/course/queries/firestore-course.queries";
import {
  preloadLessonCharacters,
  preloadLessonExercises,
  preloadLessonGrammar,
  preloadLessonReadings,
  preloadLessonVocabulary,
  primeLessonContentCache,
} from "@/features/lesson/queries/firestore-lesson-content.queries";
import { preloadLessonBootstrap } from "@/features/lesson/queries/firestore-lesson-bootstrap.queries";
import { preloadVocabGymCloudState } from "@/features/vocab-gym/queries";
import {
  CATALOG_QUERY_STALE_TIME_MS,
  LESSON_CONTENT_QUERY_STALE_TIME_MS,
  SESSION_QUERY_STALE_TIME_MS,
} from "@/lib/queryStaleTimes";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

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
    key: "feedback",
    match: (path) => path === "/feedback",
    preload: () => import("@/pages/FeedbackPage"),
  },
  {
    key: "vocab-gym",
    match: (path) => path === "/vocab-gym",
    preload: () => import("@/pages/VocabGymPage"),
  },
  {
    key: "vocab-gym-practice",
    match: (path) => path.startsWith("/vocab-gym/practice/"),
    preload: () => import("@/pages/VocabGymPracticePage"),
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
  {
    key: "forgot-password",
    match: (path) => path === "/login/forgot-password",
    preload: () => import("@/pages/ForgotPasswordPage"),
  },
  {
    key: "reset-password",
    match: (path) => path === "/login/reset-password",
    preload: () => import("@/pages/ResetPasswordPage"),
  },
];

function parseLearningPath(path: string): ParsedLearningPath | null {
  if (path === "/" || path === "/courses") {
    return { kind: "catalog" };
  }

  const lessonMatch = path.match(
    /^\/course\/([^/]+)\/lesson\/(\d+)(?:\/([^/]+))?$/i,
  );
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

  const courseMatch = path.match(/^\/course\/([^/]+)(?:\/[^/]+)?$/i);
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
        preloadPublishedCourses({
          limit: 8,
          staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
        }),
        preloadPublishedCoursesFirstPage({
          pageSize: 24,
          staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
        }),
      ]);
      return;
    }

    if (parsedPath.kind === "lesson") {
      const lessonBootstrap = await preloadLessonBootstrap({
        courseSlug: parsedPath.courseSlug,
        lessonOrder: parsedPath.lessonOrder,
        include: "entry",
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });

      const lessonId = lessonBootstrap.lesson._id;

      primeLessonContentCache({
        lessonId,
        vocabulary: lessonBootstrap.vocabulary,
        exercises: lessonBootstrap.exercises,
        readings: lessonBootstrap.readings,
        grammar: lessonBootstrap.grammar,
        characters: lessonBootstrap.characters,
      });

      void preloadLessonVocabulary({
        lessonId,
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });

      void preloadLessonReadings({
        lessonId,
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });

      void preloadLessonGrammar({
        lessonId,
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });

      void preloadLessonCharacters({
        lessonId,
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });

      void preloadLessonExercises({
        lessonId,
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });
      return;
    }

    await preloadCourseBundle({
      courseSlug: parsedPath.courseSlug,
      staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
    });

    // Route-hover preload stays lightweight: module + catalog context only.
    // Lesson content is loaded in the route loader and tab-level prefetch flow.
  } catch {
    loadedDataPreloads.delete(path);
  }
}

function preloadVocabGymRouteData(path: string): void {
  if (!path.startsWith("/vocab-gym")) {
    return;
  }

  void preloadPublishedCourses({
    limit: 100,
    staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
  }).catch(() => {
    // Keep navigation flow resilient when catalog warmup fails.
  });

  const authState = useLearnerAuthStore.getState();
  const userId = authState.user?._id?.trim() ?? "";
  if (!isAccessTokenActive(authState.accessToken) || !userId) {
    return;
  }

  void preloadVocabGymCloudState({
    userId,
    staleTimeMs: SESSION_QUERY_STALE_TIME_MS,
  }).catch(() => {
    // Practice features continue with on-demand loading.
  });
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

  preloadVocabGymRouteData(path);

  const parsedPath = parseLearningPath(path);
  if (!parsedPath) {
    return;
  }

  void preloadLearningRouteData(path, parsedPath);
}
