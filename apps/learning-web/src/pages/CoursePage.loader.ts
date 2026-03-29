import {
  courseBySlugQueryOptions,
  courseLessonsQueryOptions,
} from "@repo/queries";
import type { LoaderFunctionArgs } from "react-router";
import { queryClient } from "@/lib/query-client";

export async function courseLoader({ params }: LoaderFunctionArgs) {
  const courseSlug = params.courseSlug;
  if (!courseSlug) {
    throw new Response("Missing course slug", { status: 400 });
  }

  const [course, lessons] = await Promise.all([
    queryClient.ensureQueryData(courseBySlugQueryOptions(courseSlug)),
    queryClient.ensureQueryData(courseLessonsQueryOptions(courseSlug)),
  ]);

  return { course, lessons };
}
