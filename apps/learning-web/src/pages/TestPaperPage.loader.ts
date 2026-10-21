import type { LoaderFunctionArgs } from "react-router";
import { fetchPublishedCourseBySlug } from "@/features/course/services/firestore-course.service";
import { fetchPublishedTestPaperByRouteKey } from "@/features/test-papers/services/firestore-test-paper.service";

export async function testPaperLoader({ params }: LoaderFunctionArgs) {
  if (!params.courseSlug || !params.testPaperKey) {
    throw new Response("Missing test paper route parameters", { status: 400 });
  }
  const course = await fetchPublishedCourseBySlug(params.courseSlug);
  const testPaper = await fetchPublishedTestPaperByRouteKey(
    course._id,
    params.testPaperKey,
  );
  if (testPaper.course !== course._id) {
    throw new Response("Test paper does not belong to this course", {
      status: 404,
    });
  }
  return { course, testPaper };
}
