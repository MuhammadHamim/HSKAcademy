import { Link } from "react-router";
import type { ICourse, ILesson } from "@repo/types";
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
    <section className="grid gap-4 rounded-md border border-orange-200/80 bg-linear-to-br from-white via-amber-50/70 to-orange-50/70 p-4 shadow-sm sm:p-5">
      <div className="text-sm text-stone-500">
        <Link className="hover:text-red-700" to="/courses">
          Courses
        </Link>
        <span aria-hidden> / </span>
        <Link className="hover:text-red-700" to={`/course/${course.slug}`}>
          {course.titleEn}
        </Link>
        <span aria-hidden> / </span>
        <span>Lesson {lesson.order}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,320px)] lg:items-start">
        <div>
          <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-red-700">
            {lesson.type}
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-stone-900 sm:text-4xl">
            {lesson.titleEn}
          </h1>
          {showLessonZh ? (
            <div className="mt-2 text-3xl font-black tracking-tight text-red-700 sm:text-4xl">
              {lesson.titleZh}
            </div>
          ) : null}
          {showLessonPinyin ? (
            <div className="mt-1 text-sm font-semibold uppercase tracking-[0.12em] text-amber-700">
              {lesson.titlePinyin}
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 rounded-md border border-emerald-200 bg-linear-to-br from-emerald-50 to-teal-50 p-3 text-sm text-stone-700 shadow-sm">
          <span className="inline-flex w-fit rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700">
            {progress.percent}%
          </span>
          <div
            className="h-2 overflow-hidden rounded-md bg-emerald-200"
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
        <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
          Lesson {lesson.order}
        </span>
      </div>
    </section>
  );
}
