import { Link } from "react-router";
import type { ICourse, IProgressCourseSummary } from "@repo/types";

type CourseProgressItem = {
  course: ICourse;
  summary: IProgressCourseSummary | null | undefined;
  loading: boolean;
};

type ProfileProgressPanelProps = {
  courseProgress: CourseProgressItem[];
};

function countCompletedLessons(
  summary: IProgressCourseSummary | null | undefined,
) {
  if (!summary) return 0;

  return summary.lessons.filter((lesson) => Boolean(lesson.markedCompleteAt))
    .length;
}

function computeCoursePercent(
  summary: IProgressCourseSummary | null | undefined,
) {
  if (!summary || summary.lessons.length === 0) {
    return 0;
  }

  const total = summary.lessons.reduce(
    (sum, lesson) => sum + lesson.percent,
    0,
  );
  return Math.round(total / summary.lessons.length);
}

export function ProfileProgressPanel({
  courseProgress,
}: ProfileProgressPanelProps) {
  const totalTracks = courseProgress.length;
  const completedLessons = courseProgress.reduce(
    (sum, item) => sum + countCompletedLessons(item.summary),
    0,
  );

  return (
    <section className="grid gap-4">
      <article className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
        <h2 className="text-2xl font-black tracking-tight text-stone-900">
          Progress Profile
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Keep your learner account active to sync every lesson and exercise
          attempt.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">
              Active tracks
            </p>
            <p className="mt-1 text-2xl font-black text-amber-900">
              {totalTracks}
            </p>
          </div>
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
              Lessons completed
            </p>
            <p className="mt-1 text-2xl font-black text-emerald-900">
              {completedLessons}
            </p>
          </div>
          <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-sky-700">
              Synced device
            </p>
            <p className="mt-1 text-2xl font-black text-sky-900">1</p>
          </div>
        </div>
      </article>

      <article className="grid gap-3 rounded-md border border-stone-200/80 bg-white/90 p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-black tracking-tight text-stone-900">
            Course progress
          </h3>
          <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
            Synced
          </span>
        </div>

        {courseProgress.map((item, index) => {
          const percent = computeCoursePercent(item.summary);
          const lessonCount = item.summary?.lessons.length ?? 0;
          const completed = countCompletedLessons(item.summary);

          return (
            <div
              key={item.course._id}
              className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/70 p-3"
              data-scroll-motion
              data-scroll-delay={String((index % 4) * 0.04)}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm font-bold text-stone-800">
                  {item.course.titleEn}
                </strong>
                <span className="inline-flex rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700">
                  {item.loading ? "Syncing..." : `${percent}%`}
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-md bg-stone-200"
                aria-hidden
              >
                <span
                  className="block h-full bg-red-500 transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-stone-600">
                <span>
                  {completed}/{lessonCount} lessons completed
                </span>
                <Link
                  className="font-semibold text-red-700 hover:text-red-800"
                  to={`/course/${item.course.slug}`}
                >
                  Open track
                </Link>
              </div>
            </div>
          );
        })}
      </article>
    </section>
  );
}
