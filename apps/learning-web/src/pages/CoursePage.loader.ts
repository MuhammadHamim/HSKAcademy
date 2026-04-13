import {
  courseBySlugQueryOptions,
  courseLessonsQueryOptions,
} from "@repo/queries";
import type { LoaderFunctionArgs } from "react-router";
import { queryClient } from "@/lib/query-client";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

const COURSE_PAGE_LESSON_FIELDS = "_id,order,type,titleEn,titleZh,titlePinyin";

export async function courseLoader({ params }: LoaderFunctionArgs) {
  const courseSlug = params.courseSlug;
  if (!courseSlug) {
    throw new Response("Missing course slug", { status: 400 });
  }

  const [course, lessons] = await Promise.all([
    queryClient.ensureQueryData({
      ...courseBySlugQueryOptions(courseSlug),
      staleTime: CATALOG_QUERY_STALE_TIME_MS,
    }),
    queryClient.ensureQueryData({
      ...courseLessonsQueryOptions(courseSlug, {
        fields: COURSE_PAGE_LESSON_FIELDS,
      }),
      staleTime: CATALOG_QUERY_STALE_TIME_MS,
    }),
  ]);

  return { course, lessons };
}
