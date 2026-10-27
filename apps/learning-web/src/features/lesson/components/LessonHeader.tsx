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
    <section className="grid gap-4 rounded-md border border-slate-200 bg-linear-to-br from-white via-slate-50 to-sky-50/70 p-4 shadow-sm sm:p-5 dark:border-slate-600/70 dark:from-slate-800 dark:via-slate-800/95 dark:to-teal-950/35">
      <div className="text-sm text-stone-500 dark:text-muted-foreground">
        <Link
          className="hover:text-teal-700 dark:hover:text-teal-200"
          to="/courses"
        >
          Courses
        </Link>
        <span aria-hidden> / </span>
        <Link
          className="hover:text-teal-700 dark:hover:text-teal-200"
          to={`/course/${encodeURIComponent(course.slug.trim())}`}
        >
          {course.titleEn}
        </Link>
        <span aria-hidden> / </span>
        <span>Lesson {lesson.order}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,320px)] lg:items-start">
        <div>
          <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700 dark:border-slate-500/60 dark:bg-slate-700/70 dark:text-slate-200">
            {lesson.type}
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-stone-900 sm:text-4xl dark:text-foreground">
            {lesson.titleEn}
          </h1>
          {showLessonZh ? (
            <div className="hanzi-text mt-2 text-3xl font-semibold tracking-tight text-teal-800 sm:text-4xl dark:text-teal-100">
              {lesson.titleZh}
            </div>
          ) : null}
          {showLessonPinyin ? (
            <div className="mt-1 text-sm font-semibold lowercase tracking-[0.12em] text-slate-600 dark:text-teal-200">
              {toLowercasePinyin(lesson.titlePinyin)}
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 rounded-md border border-teal-200 bg-linear-to-br from-teal-50 to-slate-50 p-3 text-sm text-slate-700 shadow-sm dark:border-teal-800/80 dark:from-slate-700/75 dark:to-teal-950/45 dark:text-slate-200">
          <span className="inline-flex w-fit rounded-md border border-teal-300 bg-white/85 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:border-teal-700 dark:bg-slate-800/80 dark:text-teal-100">
            {progress.percent}%
          </span>
          <div
            className="h-2 overflow-hidden rounded-md bg-teal-100 dark:bg-slate-600/80"
            aria-hidden
          >
            <span
              className="block h-full bg-teal-600 transition-all duration-300 dark:bg-teal-400"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-500/60 dark:bg-slate-700/70 dark:text-slate-200">
          Lesson {lesson.order}
        </span>
      </div>
    </section>
  );
}
