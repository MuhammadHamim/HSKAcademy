import type { LoaderFunctionArgs } from "react-router";
import { preloadCourseBundle } from "@/features/course/queries/firestore-course.queries";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export async function courseLoader({ params }: LoaderFunctionArgs) {
  const courseSlug = params.courseSlug;
  if (!courseSlug) {
    throw new Response("Missing course slug", { status: 400 });
  }

  const { course, lessons } = await preloadCourseBundle({
    courseSlug,
    staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
  });

  return { course, lessons };
}
