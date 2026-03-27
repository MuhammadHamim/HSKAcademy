import { useLoaderData } from "react-router";
import type { ICourse } from "@repo/types";
import { CourseGrid } from "@/features/course/components/CourseGrid";

type CoursesPageLoaderData = {
  courses: ICourse[];
};

export default function CoursesPage() {
  const { courses } = useLoaderData() as CoursesPageLoaderData;

  return (
    <section className="list">
      <h1 style={{ marginBottom: 0 }}>All Courses</h1>
      <p style={{ marginTop: 0, color: "var(--muted)" }}>
        HSK 1 to HSK 9 supported.
      </p>
      <CourseGrid courses={courses} />
    </section>
  );
}
