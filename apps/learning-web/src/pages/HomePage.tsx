import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { coursesQueryOptions } from "@repo/queries";
import type { ICourse } from "@repo/types";
import { PageSkeleton } from "@/components/loading/PageSkeleton";
import { CourseGrid } from "@/features/course/components/CourseGrid";
import { LearnerHero } from "@/features/course/components/LearnerHero";
import { LearningAssistantPanel } from "@/features/course/components/LearningAssistantPanel";
import { useInViewport } from "@/hooks/useInViewport";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

const LEARNER_COURSE_FIELDS =
  "slug,level,titleZh,titleEn,titlePinyin,isPublished,order";
const HOME_PREVIEW_LIMIT = 3;
const HOME_FULL_LIMIT = 8;

export default function HomePage() {
  const [backgroundWarmReady, setBackgroundWarmReady] = useState(false);
  const { ref: courseSectionRef, inViewport: courseSectionInViewport } =
    useInViewport<HTMLDivElement>({
      once: true,
      rootMargin: "280px",
      threshold: 0.01,
    });

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setBackgroundWarmReady(true);
    }, 1200);

    return () => {
      window.clearTimeout(handle);
    };
  }, []);

  const {
    data: previewCourses = [],
    isPending: isPreviewPending,
    isError: isPreviewError,
  } = useQuery<ICourse[]>({
    ...coursesQueryOptions({
      sort: "order",
      isPublished: true,
      pagination: "cursor",
      limit: HOME_PREVIEW_LIMIT,
      fields: LEARNER_COURSE_FIELDS,
    }),
    staleTime: CATALOG_QUERY_STALE_TIME_MS,
  });

  const {
    data: fullCourses,
    isFetching: isFullFetching,
    isError: isFullError,
  } = useQuery<ICourse[]>({
    ...coursesQueryOptions({
      sort: "order",
      isPublished: true,
      pagination: "cursor",
      limit: HOME_FULL_LIMIT,
      fields: LEARNER_COURSE_FIELDS,
    }),
    staleTime: CATALOG_QUERY_STALE_TIME_MS,
    enabled: courseSectionInViewport || backgroundWarmReady,
  });

  const courses = fullCourses ?? previewCourses;
  const isPending = isPreviewPending && courses.length === 0;
  const isError = isPreviewError && courses.length === 0;
  const isProgressivelyLoading =
    !isPending && !isError && isFullFetching && fullCourses == null;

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
            : isProgressivelyLoading
              ? "Loading more tracks..."
              : `${totalCourses} active tracks`}
        </span>
      </header>

      <div data-motion-item>
        <LearnerHero
          courseCount={totalCourses}
          featuredCourseSlug={featuredCourse?.slug}
        />
      </div>

      <section className="grid grid-cols-1 items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div
          ref={courseSectionRef}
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
          {isError || (isFullError && courses.length === 0) ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              Could not load courses. Please refresh the page.
            </p>
          ) : isPending ? (
            <PageSkeleton compact variant="courses" />
          ) : (
            <CourseGrid courses={courses.slice(0, 8)} />
          )}
        </div>
        <div data-motion-item>
          <LearningAssistantPanel />
        </div>
      </section>
    </div>
  );
}
