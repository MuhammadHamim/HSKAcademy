import {
  courseBySlugQueryOptions,
  courseLessonsQueryOptions,
  lessonCharactersQueryOptions,
  lessonExercisesQueryOptions,
  lessonGrammarQueryOptions,
  lessonReadingsQueryOptions,
  lessonVocabularyQueryOptions,
} from "@repo/queries";
import type { LoaderFunctionArgs } from "react-router";
import { queryClient } from "@/lib/query-client";
import {
  CATALOG_QUERY_STALE_TIME_MS,
  LESSON_CONTENT_QUERY_STALE_TIME_MS,
} from "@/lib/queryStaleTimes";

export async function lessonLoader({ params }: LoaderFunctionArgs) {
  const courseSlug = params.courseSlug;
  const orderRaw = params.lessonOrder;

  if (!courseSlug || !orderRaw) {
    throw new Response("Missing route params", { status: 400 });
  }

  const lessonOrder = Number(orderRaw);
  if (Number.isNaN(lessonOrder)) {
    throw new Response("Invalid lesson order", { status: 400 });
  }

  const [course, lessons] = await Promise.all([
    queryClient.ensureQueryData({
      ...courseBySlugQueryOptions(courseSlug),
      staleTime: CATALOG_QUERY_STALE_TIME_MS,
    }),
    queryClient.ensureQueryData({
      ...courseLessonsQueryOptions(courseSlug),
      staleTime: CATALOG_QUERY_STALE_TIME_MS,
    }),
  ]);

  const lesson = lessons.find((item) => item.order === lessonOrder);
  if (!lesson) {
    throw new Response("Lesson not found", { status: 404 });
  }

  const [vocabulary, exercises] = await Promise.all([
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

  return {
    course,
    lessons,
    lesson,
    vocabulary,
    exercises,
  };
}
