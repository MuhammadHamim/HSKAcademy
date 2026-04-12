import { Link } from "react-router";
import type { ICourse, ILesson } from "@repo/types";
import { toLowercasePinyin } from "@/lib/pinyin";
import { shouldShowLocalizedLine } from "@/lib/titleDisplay";

type LessonHeaderProps = {
  course: ICourse;
  lesson: ILesson;
  progress: {
    percent: number;
    completedCount: number;
    total: number;
    isSyncing: boolean;
    lessonCompletedAt?: string;
    canMarkComplete: boolean;
    isMarkingComplete: boolean;
    completionVerification: {
      requiredTabsCompleted: number;
      requiredTabsTotal: number;
      answeredExercises: number;
      requiredAnsweredExercises: number;
      isVerifiedComplete: boolean;
    };
    markLessonComplete: (options?: { source?: "manual" | "auto-next" }) => void;
  };
};

export function LessonHeader({ course, lesson, progress }: LessonHeaderProps) {
  const showLessonZh = shouldShowLocalizedLine(lesson.titleZh, lesson.titleEn);
  const showLessonPinyin = shouldShowLocalizedLine(
    lesson.titlePinyin,
    showLessonZh ? lesson.titleZh : lesson.titleEn,
  );

  return (
    <section className="grid gap-4 rounded-md border border-blue-200/80 bg-linear-to-br from-white via-sky-50/75 to-cyan-50/70 p-4 shadow-sm sm:p-5 dark:border-blue-500/40 dark:from-slate-950 dark:via-blue-950/45 dark:to-cyan-950/35">
      <div className="text-sm text-stone-500 dark:text-muted-foreground">
        <Link
          className="hover:text-blue-700 dark:hover:text-blue-300"
          to="/courses"
        >
          Courses
        </Link>
        <span aria-hidden> / </span>
        <Link
          className="hover:text-blue-700 dark:hover:text-blue-300"
          to={`/course/${course.slug}`}
        >
          {course.titleEn}
        </Link>
        <span aria-hidden> / </span>
        <span>Lesson {lesson.order}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,320px)] lg:items-start">
        <div>
          <span className="inline-flex rounded-md border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200">
            {lesson.type}
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-stone-900 sm:text-4xl dark:text-foreground">
            {lesson.titleEn}
          </h1>
          {showLessonZh ? (
            <div className="hanzi-text mt-2 text-3xl font-semibold tracking-tight text-blue-700 sm:text-4xl dark:text-cyan-100">
              {lesson.titleZh}
            </div>
          ) : null}
          {showLessonPinyin ? (
            <div className="mt-1 text-sm font-semibold lowercase tracking-[0.12em] text-sky-700 dark:text-cyan-300">
              {toLowercasePinyin(lesson.titlePinyin)}
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 rounded-md border border-emerald-200 bg-linear-to-br from-emerald-50 to-teal-50 p-3 text-sm text-stone-700 shadow-sm dark:border-emerald-500/40 dark:from-emerald-950/50 dark:to-teal-950/50 dark:text-emerald-100">
          <span className="inline-flex w-fit rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-400/50 dark:bg-slate-950/70 dark:text-emerald-300">
            {progress.percent}%
          </span>
          <div
            className="h-2 overflow-hidden rounded-md bg-emerald-200 dark:bg-emerald-900/55"
            aria-hidden
          >
            <span
              className="block h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <span className="inline-flex rounded-md border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200">
          Lesson {lesson.order}
        </span>
      </div>
    </section>
  );
}
