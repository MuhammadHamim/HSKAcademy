import { Link } from "react-router";
import type { ICourse, ILesson } from "@repo/types";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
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
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const setShowPinyin = useLessonPreferencesStore(
    (state) => state.setShowPinyin,
  );
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);
  const setShowEnglish = useLessonPreferencesStore(
    (state) => state.setShowEnglish,
  );
  const isCompleted = Boolean(progress.lessonCompletedAt);
  const completedAtLabel = progress.lessonCompletedAt
    ? new Date(progress.lessonCompletedAt).toLocaleString()
    : undefined;
  const verificationStatus = progress.completionVerification.isVerifiedComplete
    ? "Verified"
    : isCompleted
      ? "Manual"
      : "In progress";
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
          <div className="flex items-center justify-between gap-2">
            <strong className="text-stone-800">Progress</strong>
            <span className="inline-flex rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700">
              {progress.percent}%
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-md bg-emerald-200"
            aria-hidden
          >
            <span
              className="block h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <span>
            {progress.completedCount}/{progress.total} checkpoints
            {progress.isSyncing ? " - Syncing" : ""}
          </span>

          <div className="grid gap-1 rounded-md border border-emerald-200/80 bg-white/60 px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-stone-700">Verification</span>
              <span className="inline-flex rounded-md border border-stone-200 bg-white px-2 py-0.5 font-semibold text-stone-700">
                {verificationStatus}
              </span>
            </div>
            <span>
              Required tabs:{" "}
              {progress.completionVerification.requiredTabsCompleted}/
              {progress.completionVerification.requiredTabsTotal}
            </span>
            <span>
              Exercises answered:{" "}
              {progress.completionVerification.answeredExercises}/
              {progress.completionVerification.requiredAnsweredExercises}
            </span>
          </div>

          <button
            type="button"
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-red-700 bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-red-700 active:translate-y-0.5 disabled:cursor-not-allowed disabled:border-stone-300 disabled:bg-stone-300 disabled:text-stone-700"
            onClick={() => progress.markLessonComplete()}
            disabled={
              isCompleted ||
              progress.isMarkingComplete ||
              !progress.canMarkComplete
            }
          >
            {isCompleted
              ? "Completed"
              : progress.isMarkingComplete
                ? "Saving..."
                : "Mark Complete"}
          </button>

          {isCompleted ? (
            <span className="text-xs text-emerald-700">
              Completed on {completedAtLabel}
            </span>
          ) : null}

          {!isCompleted && !progress.canMarkComplete ? (
            <span className="text-xs text-stone-500">
              Completion action is temporarily unavailable while syncing.
            </span>
          ) : null}

          {!isCompleted ? (
            <span className="text-xs text-stone-500">
              You can mark complete anytime. Verified completion requires core
              tabs and exercise threshold.
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:border-red-200 hover:bg-red-50/60 hover:text-red-700">
          <input
            className="accent-red-600"
            type="checkbox"
            checked={showPinyin}
            onChange={(event) => setShowPinyin(event.target.checked)}
          />
          Show pinyin
        </label>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:border-red-200 hover:bg-red-50/60 hover:text-red-700">
          <input
            className="accent-red-600"
            type="checkbox"
            checked={showEnglish}
            onChange={(event) => setShowEnglish(event.target.checked)}
          />
          Show English
        </label>
      </div>

      <div className="flex items-center justify-end gap-2">
        <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
          Lesson {lesson.order}
        </span>
      </div>
    </section>
  );
}
