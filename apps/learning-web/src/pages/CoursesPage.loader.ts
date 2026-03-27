import { fetchCourses } from "@repo/queries";

export async function coursesLoader() {
  const courses = await fetchCourses({ isPublished: true, sort: "order" });
  return { courses };
}
