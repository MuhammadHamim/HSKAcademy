import { useEffect, useMemo } from "react";
import type { ICourse } from "@repo/types";
import { PageSkeleton } from "@/components/loading/PageSkeleton";
import { ContentLoadError } from "@/components/ContentLoadError";
import { VersionedCourseLibrary } from "@/features/course/components/VersionedCourseLibrary";
import { usePublishedCoursesInfiniteQuery } from "@/features/course/queries/firestore-course.queries";
import { useInViewport } from "@/hooks/useInViewport";

export default function CoursesPage() {
  const { ref: loadMoreRef, inViewport: loadMoreInViewport } =
    useInViewport<HTMLDivElement>({
      rootMargin: "340px",
      threshold: 0.01,
    });

  const {
    data,
    isPending,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
    isFetching,
  } = usePublishedCoursesInfiniteQuery({ pageSize: 24 });

  const courses = useMemo<ICourse[]>(() => {
    const pages = data?.pages ?? [];
    return pages.flatMap((page) => page.items);
  }, [data?.pages]);

  useEffect(() => {
    if (!loadMoreInViewport || !hasNextPage || isFetchingNextPage) {
      return;
    }

    void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, loadMoreInViewport]);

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
      <article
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
      </article>
      {isError ? (
        <ContentLoadError
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : (
        <div data-motion-item>
          {isPending ? (
            <PageSkeleton compact variant="courses" />
          ) : (
            <>
              <VersionedCourseLibrary courses={courses} />
              <div ref={loadMoreRef} className="mt-4" aria-hidden />
              {isFetchingNextPage ? (
                <div className="mt-3 rounded-md border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-600">
                  Loading more tracks...
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </section>
  );
}
