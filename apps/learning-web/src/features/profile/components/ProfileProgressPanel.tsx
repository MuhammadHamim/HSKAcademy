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
    <section className="grid min-w-0 gap-4">
      <article className="rounded-3xl border border-border/70 bg-card p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-black tracking-tight sm:text-2xl">
          Progress Profile
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Keep your learner account active to sync every lesson and exercise
          attempt.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-primary/15 bg-primary/5 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
              Active tracks
            </p>
            <p className="mt-1 text-2xl font-black">{totalTracks}</p>
          </div>
          <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Lessons completed
            </p>
            <p className="mt-1 text-2xl font-black">{completedLessons}</p>
          </div>
          <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Synced device
            </p>
            <p className="mt-1 text-2xl font-black">1</p>
          </div>
        </div>
      </article>

      <article className="grid gap-3 rounded-3xl border border-border/70 bg-card p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-black tracking-tight">Course progress</h3>
          <span className="inline-flex rounded-full border border-primary/15 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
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
              className="grid gap-2 rounded-2xl border border-border bg-background p-3"
              data-scroll-motion
              data-scroll-delay={String((index % 4) * 0.04)}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm font-bold">
                  {item.course.titleEn}
                </strong>
                <span className="inline-flex rounded-full border border-border bg-card px-2.5 py-1 text-xs font-semibold">
                  {item.loading ? "Syncing..." : `${percent}%`}
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                aria-hidden
              >
                <span
                  className="block h-full bg-primary transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {completed}/{lessonCount} lessons completed
                </span>
                <Link
                  className="font-semibold text-primary hover:opacity-80"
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
