import { preloadPublishedCourses } from "@/features/course/queries/firestore-course.queries";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export async function coursesLoader() {
  const courses = await preloadPublishedCourses({
    limit: 24,
    staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
  });

  return { courses };
}
