import { useLoaderData } from "react-router";
import type { ICourse } from "@repo/types";
import { CourseGrid } from "@/features/course/components/CourseGrid";

type HomePageLoaderData = {
  courses: ICourse[];
};

export default function HomePage() {
  const { courses } = useLoaderData() as HomePageLoaderData;

  return (
    <>
      <section className="hero">
        <h1 style={{ margin: "0 0 0.5rem" }}>
          Interactive HSK Learning, Built Lesson-First
        </h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>
          Study vocabulary, reading, grammar, characters, flashcards, and
          exercises in one flow.
        </p>
      </section>
      <CourseGrid courses={courses.slice(0, 6)} />
    </>
  );
}
