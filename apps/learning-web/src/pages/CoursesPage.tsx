import { useLoaderData } from "react-router";
import type { ICourse } from "@repo/types";
import { CourseGrid } from "@/features/course/components/CourseGrid";

type CoursesPageLoaderData = {
  courses: ICourse[];
};

export default function CoursesPage() {
  const { courses } = useLoaderData() as CoursesPageLoaderData;

  return (
    <section className="grid gap-6">
      <article
        className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6"
        data-motion-item
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">
          Course Library
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-stone-900">
          Pick your current HSK track
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-stone-600">
          Structured lessons from HSK 1 through HSK 9, each with vocabulary,
          listening, grammar, and exercise workflows.
        </p>
      </article>
      <div data-motion-item>
        <CourseGrid courses={courses} />
      </div>
    </section>
  );
}
