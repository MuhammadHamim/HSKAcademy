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
    queryClient.ensureQueryData(courseBySlugQueryOptions(courseSlug)),
    queryClient.ensureQueryData(courseLessonsQueryOptions(courseSlug)),
  ]);

  const lesson = lessons.find((item) => item.order === lessonOrder);
  if (!lesson) {
    throw new Response("Lesson not found", { status: 404 });
  }

  const [vocabulary, readings, grammar, exercises, characters] =
    await Promise.all([
      queryClient.ensureQueryData(lessonVocabularyQueryOptions(lesson._id)),
      queryClient.ensureQueryData(lessonReadingsQueryOptions(lesson._id)),
      queryClient.ensureQueryData(lessonGrammarQueryOptions(lesson._id)),
      queryClient.ensureQueryData(lessonExercisesQueryOptions(lesson._id)),
      queryClient.ensureQueryData(lessonCharactersQueryOptions(lesson._id)),
    ]);

  return {
    course,
    lessons,
    lesson,
    vocabulary,
    readings,
    grammar,
    exercises,
    characters,
  };
}
