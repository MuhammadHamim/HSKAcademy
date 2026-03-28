import { useMemo, useState } from "react";
import type { IExercise } from "@repo/types";
import { ExerciseRenderer } from "./ExerciseRenderer";
import { useExerciseProgress } from "../hooks/useExerciseProgress";

type ExercisesTabProps = {
  exercises: IExercise[];
  courseId: string;
  lessonId: string;
};

export function ExercisesTab({
  exercises,
  courseId,
  lessonId,
}: ExercisesTabProps) {
  const { attemptsByExercise, recordAttempt, isSyncing } = useExerciseProgress({
    courseId,
    lessonId,
  });
  const [retryVersion, setRetryVersion] = useState<Record<string, number>>({});

  const grouped = useMemo(() => {
    const bySection = new Map<string, IExercise[]>();

    exercises
      .slice()
      .sort((a, b) => {
        if (a.order === b.order) {
          return a.section.localeCompare(b.section);
        }
        return a.order - b.order;
      })
      .forEach((exercise) => {
        const existing = bySection.get(exercise.section) ?? [];
        existing.push(exercise);
        bySection.set(exercise.section, existing);
      });

    return Array.from(bySection.entries());
  }, [exercises]);

  return (
    <div className="grid gap-3">
      {grouped.map(([section, sectionExercises]) => {
        const answered = sectionExercises.filter(
          (exercise) => (attemptsByExercise[exercise._id]?.attempts ?? 0) > 0,
        ).length;

        const score = sectionExercises.filter(
          (exercise) => attemptsByExercise[exercise._id]?.lastResult,
        ).length;

        const totalAttempts = sectionExercises.reduce(
          (sum, exercise) =>
            sum + (attemptsByExercise[exercise._id]?.attempts ?? 0),
          0,
        );

        const totalCorrectAttempts = sectionExercises.reduce(
          (sum, exercise) =>
            sum + (attemptsByExercise[exercise._id]?.correctAttempts ?? 0),
          0,
        );

        const incorrectExercises = sectionExercises.filter((exercise) => {
          const stats = attemptsByExercise[exercise._id];
          return Boolean(stats && stats.attempts > 0 && !stats.lastResult);
        });

        return (
          <div
            key={section}
            className="grid gap-3 rounded-md border border-stone-200 bg-white/90 p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xl font-black tracking-tight text-stone-900">
                {section}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {isSyncing ? (
                  <span className="inline-flex rounded-md border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
                    Syncing
                  </span>
                ) : null}
                <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                  {answered}/{sectionExercises.length} answered
                </span>
              </div>
            </div>

            <p className="text-sm text-stone-600">
              Complete each exercise, then retry incorrect items to reinforce
              weak spots.
            </p>

            {sectionExercises.map((exercise) => (
              <div
                key={`${exercise._id}:${retryVersion[exercise._id] ?? 0}`}
                className="grid gap-2"
              >
                <div className="toolbar toolbar-space-between">
                  <span className="badge">Question {exercise.order}</span>
                </div>
                <ExerciseRenderer
                  exercise={exercise}
                  onAnswered={(exerciseId, correct) => {
                    recordAttempt(exerciseId, section, correct);
                  }}
                />
              </div>
            ))}

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="grid gap-1">
                <strong className="text-sm font-bold text-stone-700">
                  Section Score (latest)
                </strong>
                <span className="text-sm font-semibold text-stone-800">
                  {score}/{sectionExercises.length}
                </span>
                <span className="text-xs text-stone-500">
                  Attempt accuracy: {totalCorrectAttempts}/{totalAttempts || 0}
                </span>
              </div>
              <button
                type="button"
                className="inline-flex h-9 items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 shadow-sm transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!incorrectExercises.length}
                onClick={() => {
                  setRetryVersion((prev) => {
                    const next = { ...prev };
                    for (const exercise of incorrectExercises) {
                      next[exercise._id] = (next[exercise._id] ?? 0) + 1;
                    }
                    return next;
                  });
                }}
              >
                Retry Incorrect ({incorrectExercises.length})
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
