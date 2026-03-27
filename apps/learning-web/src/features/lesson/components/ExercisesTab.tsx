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
        if (a.section === b.section) return a.order - b.order;
        return a.section.localeCompare(b.section);
      })
      .forEach((exercise) => {
        const existing = bySection.get(exercise.section) ?? [];
        existing.push(exercise);
        bySection.set(exercise.section, existing);
      });

    return Array.from(bySection.entries());
  }, [exercises]);

  return (
    <div className="list">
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
          <div key={section} className="card list">
            <div
              className="toolbar"
              style={{ justifyContent: "space-between" }}
            >
              <h3 style={{ margin: 0 }}>{section}</h3>
              <div className="toolbar">
                {isSyncing ? <span className="badge">Syncing</span> : null}
                <span className="badge">
                  {answered}/{sectionExercises.length} answered
                </span>
              </div>
            </div>

            {sectionExercises.map((exercise) => (
              <ExerciseRenderer
                key={`${exercise._id}:${retryVersion[exercise._id] ?? 0}`}
                exercise={exercise}
                onAnswered={(exerciseId, correct) => {
                  recordAttempt(exerciseId, section, correct);
                }}
              />
            ))}

            <div
              className="toolbar"
              style={{ justifyContent: "space-between" }}
            >
              <div className="list" style={{ gap: "0.25rem" }}>
                <strong>Section Score (latest)</strong>
                <span>
                  {score}/{sectionExercises.length}
                </span>
                <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                  Attempt accuracy: {totalCorrectAttempts}/{totalAttempts || 0}
                </span>
              </div>
              <button
                type="button"
                className="button ghost"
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
