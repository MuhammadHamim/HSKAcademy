import { useEffect, useMemo, useRef, useState } from "react";
import type { IExercise } from "@repo/types";
import { ExerciseRenderer } from "./ExerciseRenderer";
import { ListeningStickyAudioPlayer } from "./ListeningStickyAudioPlayer";
import { LessonFlowAction } from "./LessonFlowAction";
import { useExerciseProgress } from "../hooks/useExerciseProgress";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import {
  buildAttemptFeedbackMessage,
  buildSectionMilestoneMessage,
} from "@/lib/progressMessageEngine";

const EXERCISE_SECTIONS = ["Listening", "Reading", "Writing"] as const;

type ExerciseSectionTab = (typeof EXERCISE_SECTIONS)[number];

function resolveLessonAudioUrl(
  lessonListeningAudioUrl: string | undefined,
): string | undefined {
  if (typeof lessonListeningAudioUrl !== "string") {
    return undefined;
  }

  const trimmed = lessonListeningAudioUrl.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveExerciseAudioUrl(exercise: IExercise): string | undefined {
  const payload = exercise as unknown as {
    audio?: unknown;
    audioUrl?: unknown;
  };

  const candidates = [payload.audio, payload.audioUrl];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") {
      continue;
    }

    const trimmed = candidate.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }

  return undefined;
}

function normalizeSection(section: string): ExerciseSectionTab | null {
  const normalized = section.trim().toLowerCase();

  if (normalized === "listening") return "Listening";
  if (normalized === "reading") return "Reading";
  if (normalized === "writing") return "Writing";

  return null;
}

function crossedSeventyPercent(
  previousAnswered: number,
  nextAnswered: number,
  total: number,
): boolean {
  if (total <= 0) {
    return false;
  }

  return previousAnswered / total < 0.7 && nextAnswered / total >= 0.7;
}

type ExercisesTabProps = {
  exercises: IExercise[];
  courseId: string;
  lessonId: string;
  lessonListeningAudioUrl?: string;
  lessonTitleZh?: string;
  onMarkStepComplete?: () => void;
  onCompleteLessonAndContinue?: () => void;
  completionActionLabel?: string;
  completionActionDescription?: string;
  isCompletingLesson?: boolean;
  onRequestScrollToTop?: () => void;
};

export function ExercisesTab({
  exercises,
  courseId,
  lessonId,
  lessonListeningAudioUrl,
  lessonTitleZh,
  onMarkStepComplete,
  onCompleteLessonAndContinue,
  completionActionLabel,
  completionActionDescription,
  isCompletingLesson = false,
  onRequestScrollToTop,
}: ExercisesTabProps) {
  const { attemptsByExercise, recordAttempt, isSyncing, pendingAttemptCount } =
    useExerciseProgress({
      courseId,
      lessonId,
    });
  const pushToast = useLearnerToastStore((state) => state.pushToast);
  const [retryVersion, setRetryVersion] = useState<Record<string, number>>({});
  const sectionTopRef = useRef<HTMLDivElement | null>(null);

  const sectionExercises = useMemo<
    Record<ExerciseSectionTab, IExercise[]>
  >(() => {
    const grouped: Record<ExerciseSectionTab, IExercise[]> = {
      Listening: [],
      Reading: [],
      Writing: [],
    };

    exercises
      .slice()
      .sort((a, b) => {
        if (a.order === b.order) {
          const sectionCompare = a.section.localeCompare(b.section);
          if (sectionCompare !== 0) {
            return sectionCompare;
          }

          return String(a._id).localeCompare(String(b._id));
        }

        return a.order - b.order;
      })
      .forEach((exercise) => {
        const section = normalizeSection(exercise.section);
        if (!section) {
          return;
        }

        grouped[section].push(exercise);
      });

    return grouped;
  }, [exercises]);

  const preferredInitialSection = useMemo<ExerciseSectionTab>(() => {
    const firstAvailable = EXERCISE_SECTIONS.find(
      (section) => sectionExercises[section].length > 0,
    );

    return firstAvailable ?? "Listening";
  }, [sectionExercises]);

  const [activeSection, setActiveSection] = useState<ExerciseSectionTab>(
    preferredInitialSection,
  );

  useEffect(() => {
    setActiveSection(preferredInitialSection);
    setRetryVersion({});
  }, [lessonId, preferredInitialSection]);

  const scrollToSectionTop = () => {
    if (onRequestScrollToTop) {
      onRequestScrollToTop();
      return;
    }

    sectionTopRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handleSectionChange = (nextSection: ExerciseSectionTab) => {
    setActiveSection(nextSection);
    scrollToSectionTop();
  };

  const currentSectionExercises = sectionExercises[activeSection];
  const lessonListeningAudio = resolveLessonAudioUrl(lessonListeningAudioUrl);
  const fallbackListeningAudioUrl = sectionExercises.Listening.map((exercise) =>
    resolveExerciseAudioUrl(exercise),
  ).find((audioUrl): audioUrl is string => Boolean(audioUrl));
  const listeningAudioUrl = lessonListeningAudio || fallbackListeningAudioUrl;

  const answered = currentSectionExercises.filter(
    (exercise) => (attemptsByExercise[exercise._id]?.attempts ?? 0) > 0,
  ).length;

  const score = currentSectionExercises.filter(
    (exercise) => attemptsByExercise[exercise._id]?.lastResult,
  ).length;

  const totalAttempts = currentSectionExercises.reduce(
    (sum, exercise) => sum + (attemptsByExercise[exercise._id]?.attempts ?? 0),
    0,
  );

  const totalCorrectAttempts = currentSectionExercises.reduce(
    (sum, exercise) =>
      sum + (attemptsByExercise[exercise._id]?.correctAttempts ?? 0),
    0,
  );

  const incorrectExercises = currentSectionExercises.filter((exercise) => {
    const stats = attemptsByExercise[exercise._id];
    return Boolean(stats && stats.attempts > 0 && !stats.lastResult);
  });

  const nextExerciseSection = useMemo(() => {
    const currentIndex = EXERCISE_SECTIONS.findIndex(
      (section) => section === activeSection,
    );

    if (currentIndex < 0) {
      return undefined;
    }

    return EXERCISE_SECTIONS.slice(currentIndex + 1).find(
      (section) => sectionExercises[section].length > 0,
    );
  }, [activeSection, sectionExercises]);

  return (
    <div className="grid gap-3">
      <div ref={sectionTopRef} />
      <div className="grid gap-2 rounded-md border border-stone-200/80 bg-white/90 p-3 shadow-sm sm:grid-cols-3 sm:p-4">
        {EXERCISE_SECTIONS.map((section) => {
          const isActive = section === activeSection;
          const count = sectionExercises[section].length;

          return (
            <button
              key={section}
              type="button"
              className={[
                "inline-flex cursor-pointer items-center justify-between rounded-md border px-3 py-2 text-sm font-semibold transition-all duration-200",
                isActive
                  ? "border-red-300 bg-red-100 text-red-800 ring-2 ring-red-200"
                  : "border-stone-200 bg-white text-stone-700 hover:-translate-y-0.5 hover:border-red-200 hover:bg-red-50/70 hover:text-red-700",
              ].join(" ")}
              onClick={() => handleSectionChange(section)}
            >
              <span>{section}</span>
              <span
                className={[
                  "inline-flex min-w-6 items-center justify-center rounded-md border px-1.5 py-0.5 text-xs",
                  isActive
                    ? "border-red-300 bg-white text-red-700"
                    : "border-stone-200 bg-stone-100 text-stone-600",
                ].join(" ")}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className={[
          "grid gap-3",
          activeSection === "Listening"
            ? "lg:grid-cols-[minmax(0,1fr)_18.5rem]"
            : "",
        ].join(" ")}
      >
        <div
          className={[
            "grid gap-3 rounded-md border border-stone-200 bg-white/90 p-4 shadow-sm sm:p-5",
            activeSection === "Listening" ? "order-2 lg:order-1" : "",
          ].join(" ")}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xl font-black tracking-tight text-stone-900">
              {activeSection}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {isSyncing ? (
                <span className="inline-flex rounded-md border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
                  Syncing
                </span>
              ) : null}
              {pendingAttemptCount > 0 ? (
                <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                  {pendingAttemptCount} queued
                </span>
              ) : null}
              <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                {answered}/{currentSectionExercises.length} answered
              </span>
            </div>
          </div>

          <p className="text-sm text-stone-600">
            Complete each exercise, then retry incorrect items to reinforce weak
            spots.
          </p>

          {currentSectionExercises.length === 0 ? (
            <div className="rounded-md border border-dashed border-stone-300 bg-stone-50/70 px-4 py-3">
              <p className="text-sm font-semibold text-stone-700">
                No {activeSection.toLowerCase()} exercises available in this
                lesson yet.
              </p>
            </div>
          ) : null}

          {currentSectionExercises.map((exercise) => (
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
                  const previous = attemptsByExercise[exerciseId];
                  const nextAttemptNumber = (previous?.attempts ?? 0) + 1;
                  const recoveredFromMistake = Boolean(
                    correct &&
                    previous &&
                    previous.attempts > 0 &&
                    !previous.lastResult,
                  );

                  pushToast(
                    buildAttemptFeedbackMessage({
                      correct,
                      exerciseId,
                      section: activeSection,
                      attemptNumber: nextAttemptNumber,
                      recoveredFromMistake,
                    }),
                  );

                  const wasAnswered = (previous?.attempts ?? 0) > 0;
                  const nextAnsweredCount = wasAnswered
                    ? answered
                    : answered + 1;
                  const shouldShowMilestone =
                    !wasAnswered &&
                    (nextAnsweredCount === currentSectionExercises.length ||
                      crossedSeventyPercent(
                        answered,
                        nextAnsweredCount,
                        currentSectionExercises.length,
                      ));

                  if (shouldShowMilestone) {
                    pushToast(
                      buildSectionMilestoneMessage({
                        section: activeSection,
                        answered: nextAnsweredCount,
                        total: currentSectionExercises.length,
                      }),
                    );
                  }

                  recordAttempt(exerciseId, activeSection, correct);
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
                {score}/{currentSectionExercises.length}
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

          {nextExerciseSection ? (
            <LessonFlowAction
              title={`Ready for ${nextExerciseSection} exercises?`}
              description="This saves your Exercises section progress and opens the next exercise subsection."
              ctaLabel={`Next exercise section: ${nextExerciseSection}`}
              onCtaClick={() => {
                onMarkStepComplete?.();
                handleSectionChange(nextExerciseSection);
              }}
            />
          ) : (
            <LessonFlowAction
              title="Ready to complete this lesson?"
              description={
                completionActionDescription ??
                "This records lesson completion and continues to the next lesson if available."
              }
              ctaLabel={completionActionLabel ?? "Complete lesson"}
              onCtaClick={() => {
                onMarkStepComplete?.();
                onCompleteLessonAndContinue?.();
              }}
              disabled={!onCompleteLessonAndContinue || isCompletingLesson}
              intent="complete"
            />
          )}
        </div>

        {activeSection === "Listening" ? (
          <div className="order-1 self-start lg:order-2 lg:sticky lg:top-4">
            <ListeningStickyAudioPlayer
              audioUrl={listeningAudioUrl}
              fallbackText={lessonTitleZh ?? "听力练习"}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
