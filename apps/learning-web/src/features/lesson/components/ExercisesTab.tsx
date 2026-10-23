import { useEffect, useMemo, useRef, useState } from "react";
import { gsap } from "gsap";
import type { ExerciseType, IExercise } from "@repo/types";
import { ExerciseRenderer } from "./ExerciseRenderer";
import { ListeningStickyAudioPlayer } from "./ListeningStickyAudioPlayer";
import {
  ExerciseStickyControlBar,
  type ExerciseStickyToggleItem,
  type ExerciseStickyTextSizeControl,
} from "./ExerciseStickyControlBar";
import { LessonFlowAction } from "./LessonFlowAction";
import { useExerciseProgress } from "../hooks/useExerciseProgress";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import {
  useExerciseRendererPreferencesStore,
  type ExerciseTextSize,
  type ExerciseTypeVisibilityPreference,
} from "@/stores/exerciseRendererPreferences.store";
import { prefersReducedMotion, smoothScrollToElement } from "@/lib/motion";
import {
  buildAttemptFeedbackMessage,
  buildSectionMilestoneMessage,
} from "@/lib/progressMessageEngine";

const EXERCISE_SECTIONS = ["Listening", "Reading", "Writing"] as const;
const MAX_LISTENING_AUDIO_TRACKS = 5;

export type ExerciseSectionTab = (typeof EXERCISE_SECTIONS)[number];
type ExerciseVisibilityKey = keyof Pick<
  ExerciseTypeVisibilityPreference,
  "showQuestion" | "showPinyin" | "showEnglish" | "showAnswers"
>;

const DEFAULT_EXERCISE_VISIBILITY: ExerciseTypeVisibilityPreference = {
  showQuestion: false,
  showPinyin: false,
  showEnglish: false,
  showAnswers: false,
};

function preserveWindowScroll(action: () => void): void {
  if (typeof window === "undefined") {
    action();
    return;
  }

  const initialX = window.scrollX;
  const initialY = window.scrollY;
  action();

  const restore = () => {
    if (
      Math.abs(window.scrollX - initialX) > 1 ||
      Math.abs(window.scrollY - initialY) > 1
    ) {
      window.scrollTo(initialX, initialY);
    }
  };

  window.requestAnimationFrame(restore);
  window.setTimeout(restore, 0);
}

const EXERCISE_TYPE_VISIBILITY_FALLBACK: Partial<
  Record<ExerciseType, Partial<ExerciseTypeVisibilityPreference>>
> = {
  "fill-the-blanks": {
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "match-sentences": {
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "choose-right-answers": {
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "rearrange-words": {
    showQuestion: false,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "rearrange-sentences": {
    showQuestion: false,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "picture-to-sentence": {
    showQuestion: true,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "listen-choose-options": {
    showQuestion: false,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "listen-decide-true-false-sentence": {
    showQuestion: false,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "listen-decide-true-false-picture": {
    showQuestion: false,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "listen-choose-picture": {
    showQuestion: false,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "read-choose-picture": {
    showQuestion: true,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
  "read-decide-true-false-sentence": {
    showQuestion: true,
    showPinyin: false,
    showEnglish: false,
    showAnswers: false,
  },
};

const EXERCISE_TYPE_TOGGLE_SUPPORT: Partial<
  Record<ExerciseType, ExerciseVisibilityKey[]>
> = {
  "fill-the-blanks": ["showPinyin", "showEnglish", "showAnswers"],
  "match-sentences": ["showPinyin", "showEnglish", "showAnswers"],
  "choose-right-answers": ["showPinyin", "showEnglish", "showAnswers"],
  "rearrange-words": ["showPinyin", "showEnglish", "showAnswers"],
  "rearrange-sentences": ["showPinyin", "showEnglish", "showAnswers"],
  "picture-to-sentence": ["showPinyin", "showEnglish", "showAnswers"],
  "listen-choose-options": [
    "showQuestion",
    "showPinyin",
    "showEnglish",
    "showAnswers",
  ],
  "listen-decide-true-false-sentence": [
    "showQuestion",
    "showPinyin",
    "showEnglish",
    "showAnswers",
  ],
  "listen-decide-true-false-picture": [
    "showQuestion",
    "showPinyin",
    "showEnglish",
    "showAnswers",
  ],
  "listen-choose-picture": [
    "showQuestion",
    "showPinyin",
    "showEnglish",
    "showAnswers",
  ],
  "read-choose-picture": [
    "showQuestion",
    "showPinyin",
    "showEnglish",
    "showAnswers",
  ],
  "read-decide-true-false-sentence": [
    "showQuestion",
    "showPinyin",
    "showEnglish",
    "showAnswers",
  ],
};

const VISIBILITY_KEY_ORDER: ExerciseVisibilityKey[] = [
  "showQuestion",
  "showPinyin",
  "showEnglish",
  "showAnswers",
];

function resolveExerciseTypeVisibility(
  type: ExerciseType,
  current?: ExerciseTypeVisibilityPreference,
): ExerciseTypeVisibilityPreference {
  return {
    ...DEFAULT_EXERCISE_VISIBILITY,
    ...(EXERCISE_TYPE_VISIBILITY_FALLBACK[type] ?? {}),
    ...(current ?? {}),
  };
}

function resolveLessonAudioPlaylist(
  lessonListeningAudioUrls: string[] | undefined,
  lessonListeningAudioUrl: string | undefined,
): string[] {
  const normalizedFromList = Array.isArray(lessonListeningAudioUrls)
    ? lessonListeningAudioUrls
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(
          (item, index, self) =>
            item.length > 0 && self.indexOf(item) === index,
        )
        .slice(0, MAX_LISTENING_AUDIO_TRACKS)
    : [];

  if (normalizedFromList.length > 0) {
    return normalizedFromList;
  }

  const trimmed =
    typeof lessonListeningAudioUrl === "string"
      ? lessonListeningAudioUrl.trim()
      : "";
  return trimmed.length > 0 ? [trimmed] : [];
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

export function normalizeExerciseSection(
  section: string,
): ExerciseSectionTab | null {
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

function resolveExerciseQuestionCount(exercise: IExercise): number {
  const payload = exercise as unknown as {
    questions?: unknown;
    example?: unknown;
  };

  if (Array.isArray(payload.questions)) {
    if (exercise.type === "choose-right-answers") {
      return payload.questions.reduce((total, passage) => {
        if (!passage || typeof passage !== "object") {
          return total;
        }

        const nestedQuestions = (passage as { questions?: unknown }).questions;
        return (
          total + (Array.isArray(nestedQuestions) ? nestedQuestions.length : 0)
        );
      }, 0);
    }

    let count = payload.questions.filter(Boolean).length;

    // Match Sentences can use the first payload question as the example when
    // explicit example data is absent, so subtract it from the interactive count.
    if (exercise.type === "match-sentences" && !payload.example && count > 0) {
      count -= 1;
    }

    return Math.max(0, count);
  }

  return 1;
}

type ExercisesTabProps = {
  exercises: IExercise[];
  courseId: string;
  lessonId: string;
  lessonListeningAudioUrls?: string[];
  lessonListeningAudioUrl?: string;
  lessonTitleZh?: string;
  onMarkStepComplete?: () => void;
  onCompleteLessonAndContinue?: () => void;
  completionActionLabel?: string;
  completionActionDescription?: string;
  isCompletingLesson?: boolean;
  onRequestScrollToTop?: () => void;
  initialSection?: string;
  onSectionChange?: (section: ExerciseSectionTab) => void;
};

export function ExercisesTab({
  exercises,
  courseId,
  lessonId,
  lessonListeningAudioUrls,
  lessonListeningAudioUrl,
  lessonTitleZh,
  onMarkStepComplete,
  onCompleteLessonAndContinue,
  completionActionLabel,
  completionActionDescription,
  isCompletingLesson = false,
  onRequestScrollToTop,
  initialSection,
  onSectionChange,
}: ExercisesTabProps) {
  const { attemptsByExercise, recordAttempt, isSyncing, pendingAttemptCount } =
    useExerciseProgress({
      courseId,
      lessonId,
    });
  const pushToast = useLearnerToastStore((state) => state.pushToast);
  const visibilityByType = useExerciseRendererPreferencesStore(
    (state) => state.visibilityByType,
  );
  const setTypeVisibility = useExerciseRendererPreferencesStore(
    (state) => state.setTypeVisibility,
  );
  const textSize = useExerciseRendererPreferencesStore(
    (state) => state.textSize,
  );
  const setTextSize = useExerciseRendererPreferencesStore(
    (state) => state.setTextSize,
  );
  const [retryVersion, setRetryVersion] = useState<Record<string, number>>({});
  const [listeningToggleSignal, setListeningToggleSignal] = useState(0);
  const [isStickyAudioPlaying, setIsStickyAudioPlaying] = useState(false);
  const [hasStickyAudio, setHasStickyAudio] = useState(false);
  const sectionTopRef = useRef<HTMLDivElement | null>(null);
  const sectionPanelRef = useRef<HTMLDivElement | null>(null);

  const orderedExerciseCollection = useMemo(() => {
    const grouped: Record<ExerciseSectionTab, IExercise[]> = {
      Listening: [],
      Reading: [],
      Writing: [],
    };
    const ordered: IExercise[] = [];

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
        const section = normalizeExerciseSection(exercise.section);
        if (!section) {
          return;
        }

        grouped[section].push(exercise);
        ordered.push(exercise);
      });

    return {
      grouped,
      ordered,
    };
  }, [exercises]);

  const sectionExercises = orderedExerciseCollection.grouped;
  const orderedExercises = orderedExerciseCollection.ordered;

  const preferredInitialSection = useMemo<ExerciseSectionTab>(() => {
    const firstAvailable = EXERCISE_SECTIONS.find(
      (section) => sectionExercises[section].length > 0,
    );

    return firstAvailable ?? "Listening";
  }, [sectionExercises]);

  const [activeSection, setActiveSection] = useState<ExerciseSectionTab>(
    normalizeExerciseSection(initialSection ?? "") ?? preferredInitialSection,
  );

  useEffect(() => {
    setActiveSection(
      normalizeExerciseSection(initialSection ?? "") ?? preferredInitialSection,
    );
    setRetryVersion({});
  }, [initialSection, lessonId, preferredInitialSection]);

  const scrollToSectionTop = () => {
    if (onRequestScrollToTop) {
      onRequestScrollToTop();
      return;
    }

    smoothScrollToElement(sectionTopRef.current, {
      offsetTop: 88,
    });
  };

  const handleSectionChange = (nextSection: ExerciseSectionTab) => {
    setActiveSection(nextSection);
    onSectionChange?.(nextSection);
    scrollToSectionTop();
  };

  const currentSectionExercises = sectionExercises[activeSection];
  const questionNumberRangesByExerciseId = useMemo(() => {
    const ranges = new Map<
      string,
      { start: number; end: number; count: number }
    >();
    let cursor = 1;

    orderedExercises.forEach((exercise) => {
      const count = Math.max(0, resolveExerciseQuestionCount(exercise));
      const start = cursor;
      const end = count > 0 ? start + count - 1 : start - 1;

      ranges.set(exercise._id, {
        start,
        end,
        count,
      });

      cursor = count > 0 ? end + 1 : start;
    });

    return ranges;
  }, [orderedExercises]);

  const lessonListeningAudioPlaylist = resolveLessonAudioPlaylist(
    lessonListeningAudioUrls,
    lessonListeningAudioUrl,
  );
  const fallbackListeningAudioUrls = Array.from(
    new Set(
      sectionExercises.Listening.map((exercise) =>
        resolveExerciseAudioUrl(exercise),
      ).filter((audioUrl): audioUrl is string => Boolean(audioUrl)),
    ),
  ).slice(0, MAX_LISTENING_AUDIO_TRACKS);
  const listeningAudioUrls =
    lessonListeningAudioPlaylist.length > 0
      ? lessonListeningAudioPlaylist
      : fallbackListeningAudioUrls;
  const activeExerciseTypes = useMemo<ExerciseType[]>(
    () =>
      Array.from(
        new Set(currentSectionExercises.map((exercise) => exercise.type)),
      ),
    [currentSectionExercises],
  );

  const questionToggleLabel = useMemo(() => {
    if (activeSection === "Listening") {
      return activeExerciseTypes.includes("listen-choose-options")
        ? "Passage"
        : "Question";
    }

    if (activeSection === "Writing") {
      return "Sentence";
    }

    return "Question";
  }, [activeExerciseTypes, activeSection]);

  const stickyToggleItems = useMemo<ExerciseStickyToggleItem[]>(() => {
    return VISIBILITY_KEY_ORDER.flatMap((key) => {
      const supportedTypes = activeExerciseTypes.filter((type) =>
        (EXERCISE_TYPE_TOGGLE_SUPPORT[type] ?? []).includes(key),
      );

      if (supportedTypes.length === 0) {
        return [];
      }

      const states = supportedTypes.map((type) => {
        const resolved = resolveExerciseTypeVisibility(
          type,
          visibilityByType[type],
        );

        return resolved[key];
      });

      const allEnabled = states.every(Boolean);
      const anyEnabled = states.some(Boolean);
      const label =
        key === "showQuestion"
          ? questionToggleLabel
          : key === "showPinyin"
            ? "Pinyin"
            : key === "showEnglish"
              ? "English"
              : "Answers";

      return [
        {
          id: `exercise-sticky-${key}`,
          label,
          checked: allEnabled,
          mixed: anyEnabled && !allEnabled,
          onToggle: () => {
            const nextValue = !allEnabled;

            supportedTypes.forEach((type) => {
              preserveWindowScroll(() => {
                setTypeVisibility(type, {
                  [key]: nextValue,
                } as Partial<ExerciseTypeVisibilityPreference>);
              });
            });
          },
        },
      ];
    });
  }, [
    activeExerciseTypes,
    questionToggleLabel,
    setTypeVisibility,
    visibilityByType,
  ]);

  const textSizeControl = useMemo<ExerciseStickyTextSizeControl>(() => {
    const textSizeValue: Record<ExerciseTextSize, number> = {
      default: 0,
      large: 1,
      "extra-large": 2,
    };
    const textSizeLabel: Record<ExerciseTextSize, string> = {
      default: "Normal",
      large: "Large",
      "extra-large": "Extra large",
    };

    return {
      value: textSizeValue[textSize],
      min: 0,
      max: 2,
      label: textSizeLabel[textSize],
      onChange: (value) => {
        const nextSize: ExerciseTextSize =
          value <= 0 ? "default" : value === 1 ? "large" : "extra-large";
        preserveWindowScroll(() => {
          setTextSize(nextSize);
        });
      },
    };
  }, [setTextSize, textSize]);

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

  const retryAnimationVersion = useMemo(
    () =>
      Object.values(retryVersion).reduce(
        (sum, value) => sum + (Number.isFinite(value) ? value : 0),
        0,
      ),
    [retryVersion],
  );

  useEffect(() => {
    const sectionPanel = sectionPanelRef.current;
    if (!sectionPanel || prefersReducedMotion()) {
      return;
    }

    const headerTargets = Array.from(
      sectionPanel.querySelectorAll<HTMLElement>(
        "[data-exercise-header-motion]",
      ),
    );
    const questionTargets = Array.from(
      sectionPanel.querySelectorAll<HTMLElement>("[data-exercise-card]"),
    );

    if (headerTargets.length === 0 && questionTargets.length === 0) {
      return;
    }

    gsap.killTweensOf([...headerTargets, ...questionTargets]);

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    if (headerTargets.length > 0) {
      timeline.fromTo(
        headerTargets,
        {
          autoAlpha: 0,
          y: 8,
        },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.3,
          stagger: 0.045,
          clearProps: "opacity,visibility,transform",
        },
      );
    }

    if (questionTargets.length > 0) {
      timeline.fromTo(
        questionTargets,
        {
          autoAlpha: 0,
          y: 14,
          scale: 0.992,
        },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.4,
          stagger: 0.05,
          clearProps: "opacity,visibility,transform",
        },
        headerTargets.length > 0 ? 0.02 : 0,
      );
    }

    return () => {
      timeline.kill();
    };
  }, [activeSection, currentSectionExercises.length, retryAnimationVersion]);

  return (
    <div className="grid gap-2.5">
      <div ref={sectionTopRef} />
      <div className="grid gap-2 rounded-md border border-slate-300/80 bg-white/95 p-2 shadow-sm sm:grid-cols-3 dark:border-slate-700 dark:bg-slate-900/75">
        {EXERCISE_SECTIONS.map((section) => {
          const isActive = section === activeSection;
          const count = sectionExercises[section].length;
          const darkSectionTone =
            section === "Listening"
              ? {
                  active:
                    "dark:border-[#3366FF]/60 dark:bg-[#3366FF]/20 dark:text-[#1DA1F2] dark:ring-[#3366FF]/40",
                  inactive:
                    "dark:hover:border-[#1DA1F2]/55 dark:hover:bg-[#3366FF]/12 dark:hover:text-[#1DA1F2]",
                  activeCount:
                    "dark:border-[#1DA1F2]/55 dark:bg-[#3366FF]/24 dark:text-[#1DA1F2]",
                }
              : section === "Reading"
                ? {
                    active:
                      "dark:border-[#67E8F9]/60 dark:bg-[#00A676]/22 dark:text-[#67E8F9] dark:ring-[#00A676]/45",
                    inactive:
                      "dark:hover:border-[#67E8F9]/55 dark:hover:bg-[#00A676]/14 dark:hover:text-[#67E8F9]",
                    activeCount:
                      "dark:border-[#67E8F9]/55 dark:bg-[#00A676]/25 dark:text-[#67E8F9]",
                  }
                : {
                    active:
                      "dark:border-[#FFBB00]/60 dark:bg-[#FFBB00]/20 dark:text-[#BFDBFE] dark:ring-[#FFBB00]/42",
                    inactive:
                      "dark:hover:border-[#FFBB00]/55 dark:hover:bg-[#FFBB00]/14 dark:hover:text-[#BFDBFE]",
                    activeCount:
                      "dark:border-[#FFBB00]/55 dark:bg-[#FFBB00]/25 dark:text-[#BFDBFE]",
                  };

          return (
            <button
              key={section}
              type="button"
              className={[
                "inline-flex cursor-pointer items-center justify-between rounded-md border px-3 py-1.5 text-sm font-semibold transition-all duration-200",
                isActive
                  ? [
                      "border-sky-300 bg-sky-100 text-sky-900 ring-2 ring-sky-200",
                      darkSectionTone.active,
                    ].join(" ")
                  : [
                      "border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-sky-200 hover:bg-sky-50/70 hover:text-sky-800 dark:border-slate-700 dark:bg-slate-900/65 dark:text-slate-100",
                      darkSectionTone.inactive,
                    ].join(" "),
              ].join(" ")}
              onClick={() => handleSectionChange(section)}
            >
              <span>{section}</span>
              <span
                className={[
                  "inline-flex min-w-6 items-center justify-center rounded-md border px-1.5 py-0.5 text-xs",
                  isActive
                    ? [
                        "border-sky-300 bg-white text-sky-800",
                        darkSectionTone.activeCount,
                      ].join(" ")
                    : "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
                ].join(" ")}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <ExerciseStickyControlBar
        toggles={stickyToggleItems}
        textSizeControl={textSizeControl}
        showAudioControl={activeSection === "Listening"}
        isAudioPlaying={isStickyAudioPlaying}
        isAudioDisabled={!hasStickyAudio}
        onToggleAudio={() => {
          setListeningToggleSignal((previous) => previous + 1);
        }}
      />

      <div className={["grid gap-2.5"].join(" ")}>
        <div
          ref={sectionPanelRef}
          className={[
            "grid gap-2 rounded-md border border-slate-300 bg-white/95 p-2.5 shadow-sm sm:p-3 dark:border-slate-700 dark:bg-slate-900/75",
            activeSection === "Listening" ? "order-2" : "",
          ].join(" ")}
        >
          <div
            className="flex items-center justify-between gap-2"
            data-exercise-header-motion
          >
            <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-slate-100">
              {activeSection}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {isSyncing ? (
                <span className="inline-flex rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:border-[#00B7C2]/55 dark:bg-[#64748B]/20 dark:text-[#00B7C2]">
                  Syncing
                </span>
              ) : null}
              {pendingAttemptCount > 0 ? (
                <span className="inline-flex rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:border-[#BFDBFE]/60 dark:bg-[#BFDBFE]/16 dark:text-[#BFDBFE]">
                  {pendingAttemptCount} queued
                </span>
              ) : null}
              <span className="inline-flex rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 dark:border-[#E71225]/60 dark:bg-[#E71225]/18 dark:text-[#E71225]">
                {answered}/{currentSectionExercises.length} answered
              </span>
            </div>
          </div>

          <p
            className="text-xs text-slate-600 dark:text-slate-300"
            data-exercise-header-motion
          >
            Complete each exercise, then retry incorrect items to reinforce weak
            spots.
          </p>

          {currentSectionExercises.length === 0 ? (
            <div className="rounded-md border border-dashed border-slate-300 bg-slate-50/80 px-2.5 py-2 dark:border-slate-600 dark:bg-slate-800/35">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                No {activeSection.toLowerCase()} exercises available in this
                lesson yet.
              </p>
            </div>
          ) : null}

          {currentSectionExercises.map((exercise) => {
            const range = questionNumberRangesByExerciseId.get(
              exercise._id,
            ) ?? {
              start: 1,
              end: 1,
              count: 1,
            };

            return (
              <div
                key={`${exercise._id}:${retryVersion[exercise._id] ?? 0}`}
                className={`exercise-text-size-${textSize} grid gap-1`}
                data-exercise-card
              >
                <div className="toolbar toolbar-space-between">
                  <span className="badge">
                    {range.count > 1
                      ? `Questions ${range.start}-${range.end}`
                      : range.count === 1
                        ? `Question ${range.start}`
                        : "No questions"}
                  </span>
                </div>
                <ExerciseRenderer
                  exercise={exercise}
                  questionNumberStart={range.start}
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
            );
          })}

          <div className="flex flex-wrap items-end justify-between gap-2.5">
            <div className="grid gap-0.5">
              <strong className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Section Score (latest)
              </strong>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {score}/{currentSectionExercises.length}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-300">
                Attempt accuracy: {totalCorrectAttempts}/{totalAttempts || 0}
              </span>
            </div>
            <button
              type="button"
              className="inline-flex h-8 items-center justify-center rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-[#1DA1F2]/55 dark:hover:bg-[#1DA1F2]/15 dark:hover:text-[#1DA1F2]"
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
          <div className="order-1 self-start">
            <ListeningStickyAudioPlayer
              audioUrls={listeningAudioUrls}
              fallbackText={lessonTitleZh ?? "听力练习"}
              externalToggleSignal={listeningToggleSignal}
              onPlaybackStateChange={({ isPlaying, hasAudio }) => {
                setIsStickyAudioPlaying(isPlaying);
                setHasStickyAudio(hasAudio);
              }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
