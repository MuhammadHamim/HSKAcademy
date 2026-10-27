import type { LoaderFunctionArgs } from "react-router";
import { preloadCourseBundle } from "@/features/course/queries/firestore-course.queries";
import { fetchPublishedTestPapersByCourseId } from "@/features/test-papers/services/firestore-test-paper.service";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export async function courseLoader({ params }: LoaderFunctionArgs) {
  const courseSlug = params.courseSlug;
  if (!courseSlug) {
    throw new Response("Missing course slug", { status: 400 });
  }

  let course: Awaited<ReturnType<typeof preloadCourseBundle>>["course"];
  let lessons: Awaited<ReturnType<typeof preloadCourseBundle>>["lessons"];
  try {
    ({ course, lessons } = await preloadCourseBundle({
      courseSlug,
      staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
    }));
  } catch (error) {
    if (error instanceof Error && error.message === "Course not found.") {
      throw new Response("This course is no longer available.", {
        status: 404,
        statusText: "Course not found",
      });
    }
    throw error;
  }

  const testPapers =
    course.level === 3 || course.level === 4
      ? await fetchPublishedTestPapersByCourseId(course._id)
      : [];

  return { course, lessons, testPapers };
}
