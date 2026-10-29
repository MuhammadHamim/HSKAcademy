import type { LoaderFunctionArgs } from "react-router";
import { fetchPublishedCourseBySlug } from "@/features/course/services/firestore-course.service";
import { fetchPublishedTestPaperByRouteKey } from "@/features/test-papers/services/firestore-test-paper.service";
import { requireLearnerAuth } from "@/features/auth/services/require-learner-auth";

export async function testPaperLoader({ params, request }: LoaderFunctionArgs) {
  await requireLearnerAuth(request);
  if (!params.courseSlug || !params.testPaperKey) {
    throw new Response("Missing test paper route parameters", { status: 400 });
  }
  let course: Awaited<ReturnType<typeof fetchPublishedCourseBySlug>>;
  let testPaper: Awaited<ReturnType<typeof fetchPublishedTestPaperByRouteKey>>;
  try {
    course = await fetchPublishedCourseBySlug(params.courseSlug);
    testPaper = await fetchPublishedTestPaperByRouteKey(
      course._id,
      params.testPaperKey,
    );
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "Course not found." ||
        error.message === "Test paper not found.")
    ) {
      throw new Response("This test paper or course is no longer available.", {
        status: 404,
        statusText: "Test paper not found",
      });
    }
    throw error;
  }
  if (testPaper.course !== course._id) {
    throw new Response("Test paper does not belong to this course", {
      status: 404,
    });
  }
  return { course, testPaper };
}
