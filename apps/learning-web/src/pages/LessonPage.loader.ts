import {
  fetchCourseBySlug,
  fetchCourseLessons,
  fetchLessonCharacters,
  fetchLessonCulture,
  fetchLessonExercises,
  fetchLessonGrammar,
  fetchLessonReadings,
  fetchLessonVocabulary,
} from "@repo/queries";
import type { LoaderFunctionArgs } from "react-router";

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
    fetchCourseBySlug(courseSlug),
    fetchCourseLessons(courseSlug),
  ]);

  const lesson = lessons.find((item) => item.order === lessonOrder);
  if (!lesson) {
    throw new Response("Lesson not found", { status: 404 });
  }

  const [vocabulary, readings, grammar, exercises, characters, culture] =
    await Promise.all([
      fetchLessonVocabulary(lesson._id),
      fetchLessonReadings(lesson._id),
      fetchLessonGrammar(lesson._id),
      fetchLessonExercises(lesson._id),
      fetchLessonCharacters(lesson._id),
      fetchLessonCulture(lesson._id),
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
    culture,
  };
}
