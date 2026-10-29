import type { LoaderFunctionArgs } from "react-router";
import {
  preloadLessonCharacters,
  preloadLessonExercises,
  preloadLessonGrammar,
  preloadLessonReadings,
  preloadLessonVocabulary,
  primeLessonContentCache,
} from "@/features/lesson/queries/firestore-lesson-content.queries";
import { preloadLessonBootstrap } from "@/features/lesson/queries/firestore-lesson-bootstrap.queries";
import { LESSON_CONTENT_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import { requireLearnerAuth } from "@/features/auth/services/require-learner-auth";

export async function lessonLoader({ params, request }: LoaderFunctionArgs) {
  await requireLearnerAuth(request);
  const courseSlug = params.courseSlug;
  const orderRaw = params.lessonOrder;

  if (!courseSlug || !orderRaw) {
    throw new Response("Missing route params", { status: 400 });
  }

  const lessonOrder = Number(orderRaw);
  if (Number.isNaN(lessonOrder)) {
    throw new Response("Invalid lesson order", { status: 400 });
  }

  let lessonBootstrap: Awaited<ReturnType<typeof preloadLessonBootstrap>>;
  try {
    lessonBootstrap = await preloadLessonBootstrap({
      courseSlug,
      lessonOrder,
      include: "entry",
      staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Lesson not found.") {
      throw new Response("This lesson is no longer available.", {
        status: 404,
        statusText: "Lesson not found",
      });
    }
    throw error;
  }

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

  return lessonBootstrap;
}
