import {
  lessonBootstrapQueryOptions,
  lessonCharactersQueryOptions,
  lessonExercisesQueryOptions,
  lessonGrammarQueryOptions,
  lessonReadingsQueryOptions,
  lessonVocabularyQueryOptions,
} from "@repo/queries";
import type { LoaderFunctionArgs } from "react-router";
import { queryClient } from "@/lib/query-client";
import { LESSON_CONTENT_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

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

  const lessonBootstrap = await queryClient.ensureQueryData({
    ...lessonBootstrapQueryOptions(courseSlug, lessonOrder, {
      include: "entry",
    }),
    staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
  });

  const lessonId = lessonBootstrap.lesson._id;

  queryClient.setQueryData(
    lessonVocabularyQueryOptions(lessonId).queryKey,
    lessonBootstrap.vocabulary,
  );
  queryClient.setQueryData(
    lessonExercisesQueryOptions(lessonId).queryKey,
    lessonBootstrap.exercises,
  );
  if (lessonBootstrap.readings) {
    queryClient.setQueryData(
      lessonReadingsQueryOptions(lessonId).queryKey,
      lessonBootstrap.readings,
    );
  }
  if (lessonBootstrap.grammar) {
    queryClient.setQueryData(
      lessonGrammarQueryOptions(lessonId).queryKey,
      lessonBootstrap.grammar,
    );
  }
  queryClient.setQueryData(
    lessonCharactersQueryOptions(lessonId).queryKey,
    lessonBootstrap.characters,
  );

  return lessonBootstrap;
}
