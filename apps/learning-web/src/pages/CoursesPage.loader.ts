import { fetchCourses } from "@repo/queries";

export async function coursesLoader() {
  const courses = await fetchCourses({ sort: "order" });
  return { courses };
}
