import { fetchCourseBySlug, fetchCourseLessons } from "@repo/queries";
import type { LoaderFunctionArgs } from "react-router";

export async function courseLoader({ params }: LoaderFunctionArgs) {
  const courseSlug = params.courseSlug;
  if (!courseSlug) {
    throw new Response("Missing course slug", { status: 400 });
  }

  const [course, lessons] = await Promise.all([
    fetchCourseBySlug(courseSlug),
    fetchCourseLessons(courseSlug),
  ]);

  return { course, lessons };
}
