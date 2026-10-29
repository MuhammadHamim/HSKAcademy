import { Sparkles } from "lucide-react";
import { PageSkeleton } from "@/components/loading/PageSkeleton";
import { ContentLoadError } from "@/components/ContentLoadError";
import { usePublishedCoursesQuery } from "@/features/course/queries/firestore-course.queries";
import { VersionedCourseLibrary } from "@/features/course/components/VersionedCourseLibrary";
import { LearnerHero } from "@/features/course/components/LearnerHero";
import { LearningAssistantPanel } from "@/features/course/components/LearningAssistantPanel";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export default function HomePage() {
  const {
    data: courses = [],
    isPending,
    isError,
    isFetching,
    refetch,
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
        className="test-paper-feature rounded-md border p-4 shadow-sm sm:p-5"
        data-motion-item
      >
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime-700 dark:text-lime-300">
          New practice material
        </p>
        <h2 className="mt-1 text-xl font-black text-stone-900 dark:text-lime-50">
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
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <Sparkles className="h-3 w-3 text-amber-500" />
              <span>HSK 2.0 & 3.0</span>
            </div>
          </div>
          {isError && courses.length === 0 ? (
            <ContentLoadError
              onRetry={() => void refetch()}
              isRetrying={isFetching}
            />
          ) : isPending ? (
            <PageSkeleton compact variant="courses" />
          ) : (
            <VersionedCourseLibrary courses={courses} />
          )}
        </div>
        <div data-motion-item>
          <LearningAssistantPanel />
        </div>
      </section>
    </div>
  );
}
