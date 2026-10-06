import { PageSkeleton } from "@/components/loading/PageSkeleton";
import { usePublishedCoursesQuery } from "@/features/course/queries/firestore-course.queries";
import { CourseGrid } from "@/features/course/components/CourseGrid";
import { LearnerHero } from "@/features/course/components/LearnerHero";
import { LearningAssistantPanel } from "@/features/course/components/LearningAssistantPanel";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export default function HomePage() {
  const {
    data: courses = [],
    isPending,
    isError,
    isFetching,
  } = usePublishedCoursesQuery({
    staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
  });

  const totalCourses = courses.length;
  const featuredCourse = courses[0];

  return (
    <div className="grid gap-6">
      <header
        className="flex min-h-24 flex-wrap items-center justify-between gap-3 rounded-md border border-stone-200/80 bg-white/90 px-5 py-4 shadow-sm sm:px-6"
        data-motion-item
      >
        <div>
          <h2 className="text-2xl font-black tracking-tight text-stone-900">
            Learning Workspace
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Continue your current track and keep a consistent daily rhythm.
          </p>
        </div>
        <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
          {isPending
            ? "Loading tracks..."
            : isFetching
              ? "Refreshing tracks..."
              : `${totalCourses} active tracks`}
        </span>
      </header>

      <div data-motion-item>
        <LearnerHero
          courseCount={totalCourses}
          featuredCourseSlug={featuredCourse?.slug}
        />
      </div>

      <section
        className="attention-glow rounded-md border border-amber-200 bg-amber-50/80 p-4 shadow-sm sm:p-5 dark:border-amber-300/55 dark:bg-[#21170d] dark:shadow-[0_0_28px_rgba(245,158,11,0.14),inset_0_1px_0_rgba(255,255,255,0.08)]"
        data-motion-item
      >
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">
          New practice material
        </p>
        <h2 className="mt-1 text-xl font-black text-stone-900 dark:text-amber-50">
          HSK4 test papers are now available
        </h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-slate-300">
          Open an HSK3 or HSK4 course to find test papers alongside its lessons.
          More papers and levels are in development.
        </p>
      </section>

      <section className="grid grid-cols-1 items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div
          className="grid gap-4 rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6"
          data-motion-item
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-2xl font-black tracking-tight text-stone-900">
              Course Library
            </h2>
            <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
              HSK 1-9
            </span>
          </div>
          {isError && courses.length === 0 ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Could not load courses. Please refresh the page.
            </p>
          ) : isPending ? (
            <PageSkeleton compact variant="courses" />
          ) : (
            <CourseGrid courses={courses} />
          )}
        </div>
        <div data-motion-item>
          <LearningAssistantPanel />
        </div>
      </section>
    </div>
  );
}
