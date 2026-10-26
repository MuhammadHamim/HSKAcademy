import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { gsap } from "gsap";
import {
  BookOpen,
  CheckCircle2,
  Headphones,
  LogOut,
  PenLine,
  Play,
  Timer,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useBlocker } from "react-router";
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
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useExamModeStore } from "@/stores/examMode.store";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  useExerciseRendererPreferencesStore,
  type ExerciseTypeVisibilityPreference,
} from "@/stores/exerciseRendererPreferences.store";
import { prefersReducedMotion, smoothScrollToElement } from "@/lib/motion";
import {
  buildAttemptFeedbackMessage,
  buildSectionMilestoneMessage,
} from "@/lib/progressMessageEngine";

const EXERCISE_SECTIONS = ["Listening", "Reading", "Writing"] as const;
const MAX_LISTENING_AUDIO_TRACKS = 5;
const EXAM_TIME_CRITICAL_SECONDS = 5 * 60;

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
  examTimeLimitMinutes?: number;
  examTitle?: string;
};

type ExerciseExamScore = {
  correctCount: number;
  answeredCount: number;
  total: number;
  answers: Record<string, string>;
};

type ExamResult = {
  submittedAt: string;
  score: number;
  total: number;
  correct: number;
  wrong: number;
  correctPercent: number;
  wrongPercent: number;
  answersByQuestion: Record<string, string>;
  unscoredWritingQuestions: number;
  durationMinutes: number;
  automatic: boolean;
};

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const remainingSeconds = Math.max(0, seconds) % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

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
  examTimeLimitMinutes,
  examTitle = "Timed Exercise",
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
  const exerciseTextSize = useExerciseRendererPreferencesStore(
    (state) => state.textSize,
  );
  const setTextSize = useExerciseRendererPreferencesStore(
    (state) => state.setTextSize,
  );
  const setExamModeActive = useExamModeStore((state) => state.setActive);
  const resetExerciseSessions = useExerciseSessionStore(
    (state) => state.resetAllSessions,
  );
  const userId = useLearnerAuthStore((state) => state.user?._id ?? "guest");
  const [retryVersion, setRetryVersion] = useState<Record<string, number>>({});
  const [listeningToggleSignal, setListeningToggleSignal] = useState(0);
  const [isStickyAudioPlaying, setIsStickyAudioPlaying] = useState(false);
  const [hasStickyAudio, setHasStickyAudio] = useState(false);
  const [showExamSetup, setShowExamSetup] = useState(false);
  const [showUnansweredWarning, setShowUnansweredWarning] = useState(false);
  const [examStatus, setExamStatus] = useState<
    "idle" | "countdown" | "running" | "submitted"
  >("idle");
  const [examDuration, setExamDuration] = useState(examTimeLimitMinutes ?? 30);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [countdownNumber, setCountdownNumber] = useState(5);
  const [examResult, setExamResult] = useState<ExamResult | null>(null);
  const [isManualSubmitConfirmOpen, setIsManualSubmitConfirmOpen] =
    useState(false);
  const [showExamExitConfirm, setShowExamExitConfirm] = useState(false);
  const examScoresRef = useRef<Record<string, ExerciseExamScore>>({});
  const allowExamSubmitRef = useRef(false);
  const finalizeExamRef = useRef<(automatic: boolean) => void>(() => undefined);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const sectionTopRef = useRef<HTMLDivElement | null>(null);
  const sectionPanelRef = useRef<HTMLDivElement | null>(null);
  const answerReviewRef = useRef<HTMLDetailsElement | null>(null);
  const routeBlocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (examStatus !== "countdown" && examStatus !== "running") return false;
    const testPaperBase = (pathname: string) => {
      const parts = pathname.split("/").filter(Boolean);
      const marker = parts.indexOf("test-paper");
      return marker < 0 ? pathname : `/${parts.slice(0, marker + 2).join("/")}`;
    };
    return testPaperBase(currentLocation.pathname) !== testPaperBase(nextLocation.pathname);
  });

  useEffect(() => {
    if (routeBlocker.state !== "blocked") return;
    const shouldLeave = window.confirm(
      "You are leaving this test. If you leave now, you will lose all progress from your current test. Do you want to leave?",
    );
    if (shouldLeave) {
      resetExerciseSessions();
      setExamModeActive(false);
      routeBlocker.proceed();
    }
    else routeBlocker.reset();
  }, [routeBlocker.state, routeBlocker.proceed, routeBlocker.reset, resetExerciseSessions, setExamModeActive]);

  useEffect(() => {
    if (examStatus !== "countdown" && examStatus !== "running") return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "You will lose all progress from this test if you leave.";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [examStatus]);

  useEffect(() => {
    if (examStatus !== "submitted" || !examResult) return;
    const frame = window.requestAnimationFrame(() => {
      const review = answerReviewRef.current;
      if (!review) return;
      review.open = true;
      review.scrollIntoView({ behavior: "smooth", block: "center" });
      review.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [examResult, examStatus]);

  useEffect(
    () => () => {
      setExamModeActive(false);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    },
    [setExamModeActive],
  );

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

  const allQuestionCount = useMemo(
    () =>
      orderedExercises.reduce(
        (sum, exercise) => sum + resolveExerciseQuestionCount(exercise),
        0,
      ),
    [orderedExercises],
  );
  const unscoredWritingQuestionCount = useMemo(
    () =>
      orderedExercises.reduce(
        (sum, exercise) =>
          sum +
          (exercise.type === "picture-to-sentence"
            ? resolveExerciseQuestionCount(exercise)
            : 0),
        0,
      ),
    [orderedExercises],
  );
  const scoredQuestionCount = Math.max(
    0,
    allQuestionCount - unscoredWritingQuestionCount,
  );
  const examIsActive = examStatus === "countdown" || examStatus === "running";
  const examControlsLocked = examIsActive || examStatus === "submitted";
  const examTimeProgressPercent = useMemo(() => {
    if (examStatus === "countdown") {
      return Math.min(100, Math.max(0, ((5 - countdownNumber) / 5) * 100));
    }

    if (examStatus !== "running" || examDuration <= 0) {
      return 0;
    }

    const totalSeconds = examDuration * 60;
    return Math.min(
      100,
      Math.max(0, (1 - secondsRemaining / totalSeconds) * 100),
    );
  }, [countdownNumber, examDuration, examStatus, secondsRemaining]);
  const isExamTimeCritical =
    examStatus === "running" && secondsRemaining <= EXAM_TIME_CRITICAL_SECONDS;

  const submitExamAnswers = (automatic: boolean) => {
    if (!panelRef.current || examStatus === "submitted") return;
    allowExamSubmitRef.current = true;
    const answerButtons = Array.from(
      panelRef.current.querySelectorAll<HTMLButtonElement>("button"),
    ).filter((button) =>
      /^(submit|submit answers|check answers|check)$/i.test(
        button.textContent?.trim() ?? "",
      ),
    );
    answerButtons.forEach((button) => button.click());
    allowExamSubmitRef.current = false;

    const scores = examScoresRef.current;
    const correct = orderedExercises.reduce((sum, exercise) => {
      if (exercise.type === "picture-to-sentence") return sum;
      return sum + (scores[exercise._id]?.correctCount ?? 0);
    }, 0);
    const wrong = Math.max(0, scoredQuestionCount - correct);
    const result: ExamResult = {
      submittedAt: new Date().toISOString(),
      score: correct,
      total: scoredQuestionCount,
      correct,
      wrong,
      correctPercent:
        scoredQuestionCount > 0
          ? Math.round((correct / scoredQuestionCount) * 100)
          : 0,
      wrongPercent:
        scoredQuestionCount > 0
          ? Math.round((wrong / scoredQuestionCount) * 100)
          : 0,
      answersByQuestion: orderedExercises.reduce<Record<string, string>>(
        (answers, exercise) => ({
          ...answers,
          ...(scores[exercise._id]?.answers ?? {}),
        }),
        {},
      ),
      unscoredWritingQuestions: unscoredWritingQuestionCount,
      durationMinutes: examDuration,
      automatic,
    };
    setExamResult(result);
    setExamStatus("submitted");
    setExamModeActive(false);
    setShowUnansweredWarning(false);
    setIsManualSubmitConfirmOpen(false);
    try {
      const storageKey = `hsk.exam.results.${userId}.${lessonId}`;
      const previous = JSON.parse(
        window.localStorage.getItem(storageKey) ?? "[]",
      );
      const saved = Array.isArray(previous) ? previous : [];
      window.localStorage.setItem(
        storageKey,
        JSON.stringify([...saved, result]),
      );
    } catch {
      // Keep the result available in the current session if storage is unavailable.
    }
  };
  finalizeExamRef.current = submitExamAnswers;

  const startExamCountdown = () => {
    examScoresRef.current = {};
    setExamResult(null);
    setIsManualSubmitConfirmOpen(false);
    setShowUnansweredWarning(false);
    resetExerciseSessions();
    setRetryVersion((previous) => {
      const next = { ...previous };
      orderedExercises.forEach((exercise) => {
        next[exercise._id] = (next[exercise._id] ?? 0) + 1;
      });
      return next;
    });
    for (const exercise of orderedExercises) {
      setTypeVisibility(exercise.type, {
        showQuestion: false,
        showPinyin: false,
        showEnglish: false,
        showAnswers: false,
      });
    }
    setActiveSection("Listening");
    setExamModeActive(true);
    setCountdownNumber(5);
    setExamStatus("countdown");
    setSecondsRemaining(5);
    setShowExamSetup(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const countdownSpeech = new SpeechSynthesisUtterance(
        "Five. Four. Three. Two. One. Zero.",
      );
      countdownSpeech.rate = 1.1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(countdownSpeech);
    }
  };

  useEffect(() => {
    if (examStatus !== "countdown" && examStatus !== "running") return;
    if (secondsRemaining <= 0) {
      if (examStatus === "countdown") {
        setExamStatus("running");
        setSecondsRemaining(examDuration * 60);
        setListeningToggleSignal((previous) => previous + 1);
      } else {
        finalizeExamRef.current(true);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsRemaining((remaining) => Math.max(0, remaining - 1));
      if (examStatus === "countdown") {
        setCountdownNumber((remaining) => Math.max(0, remaining - 1));
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [examDuration, examStatus, secondsRemaining]);

  useEffect(() => {
    if (!examControlsLocked || !panelRef.current) return;
    const submissionButtons = Array.from(
      panelRef.current.querySelectorAll<HTMLButtonElement>("button"),
    ).filter((button) =>
      /^(submit|submit answers|check answers|check)$/i.test(
        button.textContent?.trim() ?? "",
      ),
    );
    const previousDisplay = submissionButtons.map(
      (button) => button.style.display,
    );
    submissionButtons.forEach((button) => {
      button.style.display = "none";
    });
    return () => {
      submissionButtons.forEach((button, index) => {
        button.style.display = previousDisplay[index] ?? "";
      });
    };
  }, [examControlsLocked, orderedExercises.length, retryVersion]);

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

  const currentSectionExercises =
    examStatus === "countdown" ||
    examStatus === "running" ||
    examStatus === "submitted"
      ? orderedExercises
      : sectionExercises[activeSection];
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
    return {
      value: exerciseTextSize,
      min: 18,
      max: 40,
      onChange: (value) => {
        preserveWindowScroll(() => {
          setTextSize(Math.min(40, Math.max(18, Math.round(value))));
        });
      },
    };
  }, [exerciseTextSize, setTextSize]);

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
      {examStatus === "idle" ? (
        <div className="relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-lime-300/80 bg-linear-to-br from-white via-lime-50/80 to-amber-50/70 p-3 shadow-[0_8px_24px_-18px_rgba(101,163,13,0.55),inset_0_1px_0_rgba(255,255,255,0.95)] sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:px-4 sm:py-3 dark:border-lime-400/30 dark:from-slate-900 dark:via-lime-950/30 dark:to-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-lime-300/70 bg-white/80 text-lime-700 shadow-sm dark:border-lime-300/25 dark:bg-lime-400/10 dark:text-lime-300">
              <Timer size={18} aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-lime-800 dark:text-lime-300">
                Practice mode
              </span>
              <span className="mt-0.5 block text-sm font-medium text-stone-700 dark:text-slate-200">
                Practice freely or start a timed exam.
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setExamDuration(examTimeLimitMinutes ?? 30);
              setShowExamSetup(true);
            }}
            className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-lime-500 bg-linear-to-r from-lime-300 via-lime-300 to-amber-300 px-4 text-sm font-extrabold text-lime-950 shadow-[0_5px_14px_-8px_rgba(77,124,15,0.75),inset_0_1px_0_rgba(255,255,255,0.8)] transition duration-200 hover:-translate-y-0.5 hover:from-lime-200 hover:via-lime-200 hover:to-amber-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white active:translate-y-0 sm:w-auto sm:px-5 dark:border-lime-300/70 dark:from-lime-400 dark:via-lime-400 dark:to-amber-400 dark:focus-visible:ring-offset-slate-900"
          >
            <Timer size={14} aria-hidden />
            Test Mode
          </button>
        </div>
      ) : null}

      {examIsActive && typeof document !== "undefined"
        ? createPortal(
            <div className="pointer-events-none fixed inset-x-0 top-[4.75rem] z-[9999] flex justify-center px-2 sm:top-20">
              <div className="pointer-events-auto relative max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl border border-white/80 bg-linear-to-b from-lime-50 via-lime-100 to-amber-100 text-stone-900 shadow-[inset_0_-14px_22px_-16px_rgba(63,98,18,0.5),inset_0_1px_0_rgba(255,255,255,0.95),0_18px_42px_-20px_rgba(101,163,13,0.55)] ring-1 ring-stone-900/5 backdrop-blur-xl dark:border-white/12 dark:from-slate-800/95 dark:via-slate-900/92 dark:to-slate-900/85 dark:text-slate-50 dark:shadow-[inset_0_-14px_22px_-16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.16),0_18px_42px_-20px_rgba(0,0,0,0.6)] dark:ring-white/10">
                <span
                  className="pointer-events-none absolute -top-7 left-1/2 h-12 w-[88%] -translate-x-1/2 rounded-[50%] bg-white/[0.9] blur-[7px] dark:bg-white/[0.1]"
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 h-[52%] bg-linear-to-b from-white/95 via-lime-50/80 to-transparent dark:from-white/16 dark:via-white/6 dark:to-transparent"
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute inset-x-2 top-1/2 h-px bg-linear-to-r from-transparent via-white/95 to-transparent dark:via-white/25"
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute -left-14 top-0 h-full w-24 -skew-x-12 bg-linear-to-r from-transparent via-white/70 to-transparent dark:via-white/14"
                  aria-hidden
                />
                <span
                  className="countdown-gloss-sweep pointer-events-none absolute inset-y-0 left-0 w-24 bg-linear-to-r from-transparent via-white/85 to-transparent dark:via-white/20"
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute inset-x-3 top-0 h-px bg-linear-to-r from-transparent via-white to-transparent dark:via-white/35"
                  aria-hidden
                />
                <div className="relative flex min-h-14 items-center gap-2 px-2 py-1.5 sm:gap-3 sm:px-3">
                  <button
                    type="button"
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/80 px-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-red-600 shadow-sm transition hover:border-red-300 hover:bg-red-100 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200 dark:hover:bg-red-500/20"
                    aria-label="Exit exam"
                    title="Exit exam"
                    onClick={() => setShowExamExitConfirm(true)}
                  >
                    <LogOut size={15} aria-hidden />
                    Exit
                  </button>
                  <div className="min-w-[6.25rem] sm:min-w-36">
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={[
                          "text-[9px] font-bold uppercase tracking-[0.16em] sm:text-[10px]",
                          isExamTimeCritical
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-lime-700 dark:text-lime-300",
                        ].join(" ")}
                      >
                        {examStatus === "countdown" ? "Starts in" : "Time left"}
                      </p>
                      {examStatus === "running" ? (
                        <span className="hidden text-[10px] font-semibold text-stone-400 sm:inline dark:text-slate-400">
                          {examDuration} min
                        </span>
                      ) : null}
                    </div>
                    <p
                      role="timer"
                      aria-live="assertive"
                      className={[
                        "mt-0.5 font-black leading-none tabular-nums tracking-tight",
                        examStatus === "countdown"
                          ? "text-xl sm:text-2xl"
                          : "text-2xl sm:text-3xl",
                        isExamTimeCritical
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-stone-900 dark:text-white",
                      ].join(" ")}
                    >
                      {examStatus === "countdown"
                        ? formatCountdown(countdownNumber)
                        : formatCountdown(secondsRemaining)}
                    </p>
                    <div
                      className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-stone-200/80 shadow-[inset_0_1px_2px_rgba(15,23,42,0.12)] dark:bg-white/10"
                      aria-hidden
                    >
                      <span
                        className={[
                          "block h-full rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] transition-[width] duration-300 ease-linear",
                          isExamTimeCritical
                            ? "bg-rose-500 dark:bg-rose-400"
                            : "bg-linear-to-r from-lime-500 to-amber-400",
                        ].join(" ")}
                        style={{ width: `${examTimeProgressPercent}%` }}
                      />
                    </div>
                  </div>
                  <div className="h-8 w-px shrink-0 bg-stone-200 dark:bg-white/15" />
                  <ListeningStickyAudioPlayer
                    compact
                    controlsDisabled={examStatus !== "running"}
                    audioUrls={listeningAudioUrls}
                    fallbackText={lessonTitleZh ?? "Listening"}
                    externalToggleSignal={listeningToggleSignal}
                    onPlaybackStateChange={({ isPlaying, hasAudio }) => {
                      setIsStickyAudioPlaying(isPlaying);
                      setHasStickyAudio(hasAudio);
                    }}
                  />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {showExamSetup && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-[10000] grid place-items-center overflow-y-auto overscroll-contain bg-stone-950/55 p-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm"
              role="presentation"
            >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-rules-title"
            className="grid max-h-[75dvh] w-full max-w-xl gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl shadow-stone-950/20 sm:p-6 dark:border-slate-700 dark:bg-slate-900"
          >
            <span
              className="h-1 w-14 rounded-full bg-linear-to-r from-lime-400 via-lime-500 to-amber-400"
              aria-hidden
            />
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-lime-200 bg-lime-50 text-lime-700 dark:border-lime-400/30 dark:bg-lime-500/15 dark:text-lime-300">
                <Timer size={20} aria-hidden />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-lime-700 dark:text-lime-300">
                  Test Mode · {allQuestionCount} questions
                </p>
                <h2
                  id="exam-rules-title"
                  className="mt-1 text-2xl font-black text-stone-900 dark:text-white"
                >
                  Before you begin
                </h2>
              </div>
            </div>
            <ul className="grid list-disc gap-1.5 pl-5 text-sm leading-relaxed text-stone-700 marker:text-lime-500 dark:text-slate-200 dark:marker:text-lime-400">
              <li>
                Your timer stays visible while you work. When it reaches zero,
                your answers are submitted automatically.
              </li>
              <li>
                Pinyin, English meanings, passages, and answers are hidden
                during the test.
              </li>
              <li>
                Answer questions in any section. You can submit once at any
                time; retaking starts a new attempt.
              </li>
              <li>
                Each scored question is worth one mark. Blank answers count as
                wrong.
              </li>
              {unscoredWritingQuestionCount > 0 ? (
                <li>
                  Picture sentence writing questions (Questions 96–100) are not
                  included in your score.
                </li>
              ) : null}
            </ul>
            <label className="grid gap-1.5 text-sm font-semibold text-stone-800 dark:text-slate-100">
              Time limit (minutes)
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={examTimeLimitMinutes ?? 180}
                value={examDuration}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setExamDuration(
                    Math.min(
                      examTimeLimitMinutes ?? 180,
                      Math.max(1, Number.isFinite(value) ? value : 1),
                    ),
                  );
                }}
                className="h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-lg font-semibold text-stone-900 transition focus:border-lime-500 focus:outline-none focus:ring-2 focus:ring-lime-500/30 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              />
              {examTimeLimitMinutes ? (
                <span className="text-xs font-normal text-stone-500 dark:text-slate-400">
                  You may reduce the {examTimeLimitMinutes}-minute maximum.
                </span>
              ) : (
                <span className="text-xs font-normal text-stone-500 dark:text-slate-400">
                  Choose between 1 and 180 minutes for this session.
                </span>
              )}
            </label>
            <div className="flex flex-col-reverse gap-2 border-t border-stone-200/80 pt-3 sm:flex-row sm:justify-end dark:border-slate-700">
              <button
                type="button"
                className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-600 transition hover:bg-stone-50 hover:text-stone-900 sm:w-auto dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() => setShowExamSetup(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-lime-600/70 bg-linear-to-r from-lime-400 via-lime-400 to-amber-300 px-3 text-sm font-black text-lime-950 shadow-md shadow-lime-600/25 transition hover:from-lime-300 hover:via-lime-300 hover:to-amber-200 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-600 sm:w-auto sm:px-5"
                onClick={startExamCountdown}
              >
                <Play size={15} aria-hidden />
                I understand · Start test
              </button>
            </div>
          </section>
            </div>,
            document.body,
          )
        : null}

      {isManualSubmitConfirmOpen ? (
        <div className="fixed inset-0 z-[130] grid items-start justify-items-center overflow-y-auto overscroll-contain bg-stone-950/55 p-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:place-items-center">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="exam-submit-title"
            className="my-auto grid max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1.5rem)] w-full max-w-md gap-4 overflow-y-auto overscroll-contain rounded-xl border border-lime-200/80 bg-white p-4 shadow-2xl shadow-stone-950/20 sm:p-5 dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-lime-200 bg-lime-50 text-lime-700 dark:border-lime-400/30 dark:bg-lime-500/15 dark:text-lime-300">
                <CheckCircle2 aria-hidden="true" size={23} />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-lime-700 dark:text-lime-300">Final step</p>
                <h2 id="exam-submit-title" className="mt-1 text-xl font-black text-slate-900 dark:text-white">Submit this test?</h2>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {showUnansweredWarning
                ? "Some questions may be unanswered. You can return to fill them in, or submit now; blank answers count as wrong."
                : "You can submit this attempt only once. Your answers will be checked and the results will be shown."}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 sm:w-auto dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() => {
                  setIsManualSubmitConfirmOpen(false);
                  setShowUnansweredWarning(false);
                }}
              >
                Return to test
              </button>
              <button
                type="button"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-lime-600/70 bg-linear-to-r from-lime-400 via-lime-400 to-amber-300 px-4 text-sm font-black text-lime-950 shadow-md shadow-lime-600/25 transition hover:from-lime-300 hover:via-lime-300 hover:to-amber-200 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-600 sm:w-auto"
                onClick={() => submitExamAnswers(false)}
              >
                <CheckCircle2 aria-hidden="true" size={16} />
                Submit once
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {showExamExitConfirm && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[10000] grid items-start justify-items-center overflow-y-auto overscroll-contain bg-stone-950/55 p-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:place-items-center">
              <section
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="exam-exit-title"
                className="my-auto grid max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1.5rem)] w-full max-w-md gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-stone-200 bg-white p-4 shadow-2xl shadow-stone-950/20 sm:p-5 dark:border-slate-700 dark:bg-slate-900"
              >
                <span
                  className="h-1 w-14 rounded-full bg-linear-to-r from-red-400 via-rose-500 to-amber-400"
                  aria-hidden
                />
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-red-200 bg-red-50 text-red-600 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">
                    <LogOut size={20} aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-300">
                      Leave test
                    </p>
                    <h2
                      id="exam-exit-title"
                      className="mt-1 text-xl font-black text-stone-900 dark:text-white"
                    >
                      Exit this exam?
                    </h2>
                  </div>
                </div>
                <p className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-sm leading-relaxed text-stone-700 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-slate-200">
                  This attempt will end without a score. You can return to
                  practice or start a new test later.
                </p>
                <div className="flex flex-col-reverse gap-2 border-t border-stone-200/80 pt-3 sm:flex-row sm:justify-end dark:border-slate-700">
                  <button
                    type="button"
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 sm:w-auto dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    onClick={() => setShowExamExitConfirm(false)}
                  >
                    Keep taking test
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-700/80 bg-red-600 px-4 text-sm font-bold text-white shadow-md shadow-red-900/20 transition hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 sm:w-auto"
                    onClick={() => {
                      window.speechSynthesis?.cancel();
                      setExamModeActive(false);
                      setExamStatus("idle");
                      setShowExamExitConfirm(false);
                      resetExerciseSessions();
                      setRetryVersion((previous) => {
                        const next = { ...previous };
                        orderedExercises.forEach((exercise) => {
                          next[exercise._id] = (next[exercise._id] ?? 0) + 1;
                        });
                        return next;
                      });
                    }}
                  >
                    <LogOut size={15} aria-hidden />
                    Exit exam
                  </button>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}

      {examStatus === "submitted" && examResult ? (
        <section
          className="grid gap-4 rounded-xl border border-lime-200/80 bg-white p-4 shadow-sm sm:p-5 dark:border-lime-400/25 dark:bg-slate-900"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-lime-700 dark:text-lime-300">
                Test submitted {examResult.automatic ? "automatically" : ""}
              </p>
              <h3 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                Score: {examResult.score}/{examResult.total}
              </h3>
            </div>
            <span className="rounded-lg border border-lime-200 bg-lime-50 px-3 py-2 text-sm font-bold text-lime-800 dark:border-lime-400/30 dark:bg-lime-500/15 dark:text-lime-100">
              {examResult.correctPercent}% correct
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <strong className="block text-lg text-lime-700 dark:text-lime-300">{examResult.correct}</strong>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Correct · {examResult.correctPercent}%
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <strong className="block text-lg text-slate-900 dark:text-white">{examResult.wrong}</strong>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Wrong or blank · {examResult.wrongPercent}%
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <strong className="block text-lg text-slate-900 dark:text-white">{examResult.total}</strong>
              <span className="text-xs text-slate-600 dark:text-slate-300">Scored questions</span>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/70">
              <strong className="block text-lg">
                {formatCountdown(
                  Math.max(
                    0,
                    examResult.durationMinutes * 60 - secondsRemaining,
                  ),
                )}
              </strong>
              <span className="text-xs">Time used</span>
            </div>
          </div>
          {examResult.unscoredWritingQuestions > 0 ? (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
              Score is calculated without the picture sentence writing questions
              (Questions 96–100: Look at the pictures and make sentences with
              the given words).
            </p>
          ) : null}
          <details ref={answerReviewRef} tabIndex={-1} className="scroll-mt-28 rounded-lg border border-lime-200/70 bg-lime-50/40 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-lime-500 dark:border-lime-400/20 dark:bg-slate-800/60">
            <summary className="cursor-pointer font-bold text-slate-800 dark:text-slate-100">
              Review your submitted answers
            </summary>
            <div className="mt-2 grid max-h-64 gap-1 overflow-y-auto">
              {Object.entries(examResult.answersByQuestion).map(
                ([questionId, answer]) => (
                  <p
                    key={questionId}
                    className="rounded-md bg-white/80 px-2 py-1 text-xs dark:bg-lime-500/10"
                  >
                    <strong>{questionId}:</strong> {answer || "No answer"}
                  </p>
                ),
              )}
              {Object.keys(examResult.answersByQuestion).length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Question feedback is shown with the paper below.
                </p>
              ) : null}
            </div>
          </details>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-lime-600/70 bg-linear-to-r from-lime-400 via-lime-400 to-amber-300 px-4 text-sm font-black text-lime-950 shadow-sm shadow-lime-600/20 transition hover:from-lime-300 hover:via-lime-300 hover:to-amber-200 hover:shadow-md"
              onClick={() => {
                const blob = new Blob(
                  [
                    JSON.stringify(
                      { title: examTitle, result: examResult },
                      null,
                      2,
                    ),
                  ],
                  { type: "application/json" },
                );
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = `hsk-test-result-${lessonId}-${Date.now()}.json`;
                link.click();
                URL.revokeObjectURL(url);
              }}
            >
              Save Results
            </button>
            <button
              type="button"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-4 text-sm font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-500/10 dark:text-amber-100 dark:hover:bg-amber-500/20"
              onClick={() => {
                setExamStatus("idle");
                setExamModeActive(false);
                setShowExamSetup(true);
                setExamDuration(examTimeLimitMinutes ?? 30);
              }}
            >
              Retake this test
            </button>
          </div>
          <p className="text-[11px] text-stone-500 dark:text-slate-400">
            This attempt has been saved on this device. Each retake creates a
            separate result.
          </p>
        </section>
      ) : null}

      <div
        role="group"
        aria-label="Exercise sections"
        className={
          examIsActive || examStatus === "submitted"
            ? "hidden"
            : "grid grid-cols-3 gap-1.5 rounded-2xl border border-stone-200/90 bg-stone-100/75 p-1.5 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] sm:gap-2 sm:p-2 dark:border-white/10 dark:bg-slate-900/70 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]"
        }
      >
        {EXERCISE_SECTIONS.map((section) => {
          const isActive = section === activeSection;
          const count = sectionExercises[section].length;
          const SectionIcon =
            section === "Listening"
              ? Headphones
              : section === "Reading"
                ? BookOpen
                : PenLine;

          return (
            <button
              key={section}
              type="button"
              aria-pressed={isActive}
              className={[
                "inline-flex min-h-12 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[11px] font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 focus-visible:ring-offset-2 active:scale-[0.98] sm:gap-2 sm:px-4 sm:text-sm dark:focus-visible:ring-offset-slate-950",
                isActive
                  ? "border-lime-500 bg-linear-to-b from-lime-50 to-white text-lime-950 shadow-[0_3px_10px_-5px_rgba(101,163,13,0.55),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-lime-400/30 dark:border-lime-300 dark:from-lime-400/25 dark:to-lime-500/10 dark:text-lime-100 dark:ring-lime-300/25"
                  : "border-transparent bg-transparent text-stone-600 hover:border-stone-200 hover:bg-white/90 hover:text-stone-950 hover:shadow-sm dark:text-slate-300 dark:hover:border-white/10 dark:hover:bg-white/8 dark:hover:text-white",
              ].join(" ")}
              onClick={() => handleSectionChange(section)}
            >
              <SectionIcon className="size-4 shrink-0 max-[380px]:hidden" aria-hidden />
              <span className="truncate">{section}</span>
              <span
                className={[
                  "inline-flex min-w-5 shrink-0 items-center justify-center rounded-full border px-1 py-0.5 text-[10px] tabular-nums sm:min-w-6 sm:px-1.5 sm:text-[11px]",
                  isActive
                    ? "border-lime-500/45 bg-white/90 text-lime-900 dark:border-lime-200/35 dark:bg-slate-950/35 dark:text-lime-100"
                    : "border-stone-200/80 bg-white/70 text-stone-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400",
                ].join(" ")}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {!examIsActive ? (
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
      ) : null}

      <div className={["grid gap-2.5"].join(" ")}>
        <div
          ref={(node) => {
            sectionPanelRef.current = node;
            panelRef.current = node;
          }}
          onPointerDownCapture={(event) => {
            if (examStatus === "countdown") {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onClickCapture={(event) => {
            if (!examControlsLocked || allowExamSubmitRef.current) return;
            const target =
              event.target instanceof Element
                ? event.target.closest("button")
                : null;
            if (
              target &&
              /^(submit|submit answers|check answers|check)$/i.test(
                target.textContent?.trim() ?? "",
              )
            ) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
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
              {examIsActive ? examTitle : activeSection}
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
                className={
                  examStatus === "submitted"
                    ? "pointer-events-none grid gap-1"
                    : "grid gap-1"
                }
                style={
                  {
                    "--exercise-hanzi-size": `${exerciseTextSize}px`,
                  } as CSSProperties
                }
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
                  {examIsActive ? (
                    <span className="badge">{exercise.section}</span>
                  ) : null}
                </div>
                <ExerciseRenderer
                  exercise={exercise}
                  questionNumberStart={range.start}
                  onAnswered={(exerciseId, correct, scoreDetails) => {
                    if (
                      examStatus === "running" &&
                      allowExamSubmitRef.current
                    ) {
                      if (exercise.type !== "picture-to-sentence") {
                        const total = scoreDetails?.total ?? range.count;
                        const nextScore = {
                          correctCount: Math.min(
                            total,
                            scoreDetails?.correctCount ?? (correct ? total : 0),
                          ),
                          answeredCount: scoreDetails?.answeredCount ?? total,
                          total,
                          answers: scoreDetails?.answers ?? {},
                        };
                        examScoresRef.current = {
                          ...examScoresRef.current,
                          [exerciseId]: nextScore,
                        };
                      }
                      return;
                    }
                    if (examStatus !== "idle") return;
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

          {examStatus === "running" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-lime-200/80 bg-linear-to-r from-lime-50/80 via-white to-amber-50/70 px-3 py-2.5 dark:border-lime-400/25 dark:from-lime-500/10 dark:via-slate-900/40 dark:to-amber-500/10">
              <p className="text-sm font-medium text-stone-700 dark:text-slate-200">
                Answers are saved when you submit the whole test.
              </p>
              <button
                type="button"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-lime-600/70 bg-linear-to-r from-lime-400 via-lime-400 to-amber-300 px-4 text-sm font-black text-lime-950 shadow-sm shadow-lime-600/20 transition hover:from-lime-300 hover:via-lime-300 hover:to-amber-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-600"
                onClick={() => {
                  const panel = panelRef.current;
                  const selectedChoices =
                    panel?.querySelectorAll(
                      "[data-exercise-answer-selected='true']",
                    ).length ?? 0;
                  const filledTextFields = panel
                    ? Array.from(
                        panel.querySelectorAll<
                          HTMLInputElement | HTMLTextAreaElement
                        >(
                          "input:not([type=radio]):not([type=checkbox]):not([type=range]), textarea",
                        ),
                      ).filter((field) => field.value.trim().length > 0).length
                    : 0;
                  const responseEvidence =
                    selectedChoices +
                    filledTextFields +
                    (panel?.querySelectorAll(
                      "input:checked, [aria-pressed='true']",
                    ).length ?? 0);
                  setShowUnansweredWarning(responseEvidence < allQuestionCount);
                  setIsManualSubmitConfirmOpen(true);
                }}
              >
                Submit test
              </button>
            </div>
          ) : null}

          {examStatus !== "running" &&
          examStatus !== "countdown" &&
          examStatus !== "submitted" ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-2.5">
                <div className="grid gap-0.5">
                  <strong className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Section Score (latest)
                  </strong>
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {score}/{currentSectionExercises.length}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-300">
                    Attempt accuracy: {totalCorrectAttempts}/
                    {totalAttempts || 0}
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
            </>
          ) : null}
        </div>

          {activeSection === "Listening" && !examIsActive ? (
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
