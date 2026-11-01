import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { gsap } from "gsap";
import { Link, useLoaderData, useNavigate, useParams } from "react-router";
import {
  BookOpenText,
  Brain,
  CheckCircle2,
  FileText,
  Languages,
  LibraryBig,
  PenSquare,
  type LucideIcon,
} from "lucide-react";
import { preloadLearningRoute } from "@/Route/route-preload";
import type {
  ID,
  ILesson,
  IVocabGymPracticeConfig,
  IVocabulary,
  VocabGymFlashDirection,
} from "@repo/types";
import {
  useLessonPreferencesStore,
  type StandardTab,
} from "@/stores/lessonPreferences.store";
import { FlashcardDirectionSelector } from "@/features/vocab-gym/components/FlashcardDirectionSelector";
import type { LessonLoaderData } from "./lesson.types";
import { LessonHeader } from "./LessonHeader";
import { ExerciseStickyControlBar } from "./ExerciseStickyControlBar";
import { useLessonProgress } from "../hooks/useLessonProgress";
import { LessonFlowAction } from "./LessonFlowAction";
import {
  preloadLessonExercises,
  preloadLessonCharacters,
  preloadLessonGrammar,
  preloadLessonReadings,
  preloadLessonVocabulary,
  useLessonCharactersFirestoreQuery,
  useLessonExercisesFirestoreQuery,
  useLessonGrammarFirestoreQuery,
  useLessonReadingsFirestoreQuery,
  useLessonVocabularyFirestoreQuery,
} from "@/features/lesson/queries/firestore-lesson-content.queries";
import { LESSON_CONTENT_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import { stopAllAudioPlayback } from "@/lib/audio";
import { prefersReducedMotion, smoothScrollToElement } from "@/lib/motion";
import { useActivityTracking } from "@/features/activity/ActivityTrackingProvider";
import { usePublishedCoursesQuery } from "@/features/course/queries";
import {
  type CreateVocabGymPracticeInput,
  VocabGymCreatePracticeModal,
} from "@/features/vocab-gym/components/VocabGymCreatePracticeModal";
import {
  patchVocabGymCloudState,
  preloadVocabGymCloudState,
} from "@/features/vocab-gym/queries";
import {
  fetchLessonsByCourseIds,
  fetchVocabularyByCourseIds,
} from "@/features/vocab-gym/services/vocab-gym-deck.service";
import {
  buildPracticeAutoName,
  normalizeIdList,
  sanitizePracticeName,
  validatePracticeLessonSelection,
} from "@/features/vocab-gym/utils/create-practice";
import { filterPracticeVocabulary } from "@/features/vocab-gym/utils/practice-deck";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";

const LazyVocabularyTab = lazy(async () => {
  const module = await import("./VocabularyTab");
  return { default: module.VocabularyTab };
});

const LazyReadingTab = lazy(async () => {
  const module = await import("./ReadingTab");
  return { default: module.ReadingTab };
});

const LazyGrammarTab = lazy(async () => {
  const module = await import("./GrammarTab");
  return { default: module.GrammarTab };
});

const LazyCharactersTab = lazy(async () => {
  const module = await import("./CharactersTab");
  return { default: module.CharactersTab };
});

const LazyFlashcardsTab = lazy(async () => {
  const module = await import("./FlashcardsTab");
  return { default: module.FlashcardsTab };
});

const LazyExercisesTab = lazy(async () => {
  const module = await import("./ExercisesTab");
  return { default: module.ExercisesTab };
});

function preloadTabModule(tabKey: StandardTabItem["key"]): void {
  if (typeof window === "undefined") {
    return;
  }

  if (tabKey === "reading") {
    void import("./ReadingTab");
    return;
  }

  if (tabKey === "grammar") {
    void import("./GrammarTab");
    return;
  }

  if (tabKey === "characters") {
    void import("./CharactersTab");
    return;
  }

  if (tabKey === "flashcards") {
    void import("./FlashcardsTab");
    return;
  }

  if (tabKey === "exercises") {
    void import("./ExercisesTab");
  }
}

const STANDARD_TABS = [
  {
    key: "vocabulary",
    label: "Vocabulary",
    icon: LibraryBig,
    tone: "from-[#e8f2ff] to-[#dcebff] dark:from-[#13223a] dark:to-[#17304f]",
  },
  {
    key: "reading",
    label: "Reading",
    icon: BookOpenText,
    tone: "from-[#eff8f7] to-[#e3f2ef] dark:from-[#30413f] dark:to-[#293b3a]",
  },
  {
    key: "grammar",
    label: "Grammar",
    icon: Languages,
    tone: "from-[#f7f5ee] to-[#efeee4] dark:from-[#414039] dark:to-[#343a3a]",
  },
  {
    key: "characters",
    label: "Characters",
    icon: PenSquare,
    tone: "from-[#eef3ff] to-[#e2eeff] dark:from-[#1a2242] dark:to-[#122b3e]",
  },
  {
    key: "flashcards",
    label: "Flashcards",
    icon: Brain,
    tone: "from-[#f1f5f2] to-[#e6eee9] dark:from-[#34413e] dark:to-[#2b3b39]",
  },
  {
    key: "exercises",
    label: "Exercises",
    icon: PenSquare,
    tone: "from-[#ecf7ff] to-[#dff2ff] dark:from-[#11273c] dark:to-[#13354a]",
  },
] as const;

type StandardTabItem = (typeof STANDARD_TABS)[number];

function LessonTabButton({
  tab,
  active,
  completed,
  onClick,
  buttonRef,
}: {
  tab: StandardTabItem;
  active: boolean;
  completed: boolean;
  onClick: () => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}) {
  const Icon = tab.icon as LucideIcon;

  return (
    <button
      type="button"
      ref={buttonRef}
      className={[
        "group relative inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-semibold transition-all duration-200 cursor-pointer",
        active
          ? "border-teal-600 bg-linear-to-r from-teal-100 to-cyan-100 text-teal-950 ring-2 ring-teal-200 shadow-sm dark:border-teal-500/70 dark:from-teal-900/80 dark:to-slate-700 dark:text-teal-50 dark:ring-teal-500/30"
          : completed
            ? "border-emerald-200 bg-linear-to-r from-emerald-50 to-cyan-50 text-emerald-700 shadow-sm hover:-translate-y-0.5 hover:border-emerald-300 hover:text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:border-emerald-500/55 dark:hover:bg-emerald-500/28"
            : `border-slate-200 bg-linear-to-r ${tab.tone} text-slate-700 hover:-translate-y-0.5 hover:border-teal-300 hover:text-teal-900 hover:shadow-sm dark:border-slate-600/70 dark:text-slate-100 dark:hover:border-teal-700 dark:hover:from-teal-950/50 dark:hover:to-slate-700 dark:hover:text-teal-100`,
      ].join(" ")}
      onClick={onClick}
    >
      <Icon size={14} aria-hidden />
      {tab.label}
      {completed ? (
        <span className="inline-flex items-center justify-center rounded-md bg-emerald-500/16 p-0.5 text-emerald-600 dark:bg-emerald-400/20 dark:text-emerald-300">
          <CheckCircle2 size={12} aria-hidden />
        </span>
      ) : null}
      {active ? (
        <span className="absolute inset-x-1 -bottom-1.5 h-0.5 rounded-md bg-teal-600 dark:bg-teal-400" />
      ) : null}
    </button>
  );
}

function TabLoadingFallback({ label }: { label: string }) {
  return (
    <div className="grid gap-2 rounded-md border border-stone-200 bg-white/90 p-4 shadow-sm sm:p-5 dark:border-border dark:bg-card/90">
      <span className="text-xs font-semibold uppercase tracking-wider text-stone-600 dark:text-muted-foreground">
        Loading {label}...
      </span>
      <div className="skeleton-block h-3 w-full max-w-44 rounded-md" />
      <div className="skeleton-block h-3 w-full max-w-80 rounded-md" />
      <div className="skeleton-block h-9 w-full rounded-md" />
    </div>
  );
}

function generatePracticeId(): ID {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `practice-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`;
}

export function LessonPage() {
  const data = useLoaderData() as LessonLoaderData;
  const navigate = useNavigate();
  const params = useParams<{
    lessonTab?: string;
    exerciseSection?: string;
  }>();
  const lessonContentTopRef = useRef<HTMLDivElement | null>(null);
  const tabContentRef = useRef<HTMLDivElement | null>(null);
  const activeTabStatusRef = useRef<HTMLSpanElement | null>(null);
  const tabButtonRefs = useRef<
    Partial<Record<StandardTab, HTMLButtonElement | null>>
  >({});
  const previousCompletedTabsRef = useRef<Set<StandardTab>>(new Set());
  const activeStandardTab = useLessonPreferencesStore(
    (state) => state.activeStandardTab,
  );
  const setActiveStandardTab = useLessonPreferencesStore(
    (state) => state.setActiveStandardTab,
  );
  const showPinyin = useLessonPreferencesStore((state) => state.showPinyin);
  const setShowPinyin = useLessonPreferencesStore(
    (state) => state.setShowPinyin,
  );
  const showEnglish = useLessonPreferencesStore((state) => state.showEnglish);
  const setShowEnglish = useLessonPreferencesStore(
    (state) => state.setShowEnglish,
  );
  const toneColors = useLessonPreferencesStore((state) => state.toneColors);
  const setToneColors = useLessonPreferencesStore(
    (state) => state.setToneColors,
  );
  const readingTextSize = useLessonPreferencesStore(
    (state) => state.readingTextSize,
  );
  const setReadingTextSize = useLessonPreferencesStore(
    (state) => state.setReadingTextSize,
  );
  const [flashcardDirection, setFlashcardDirection] =
    useState<VocabGymFlashDirection>("zh-en");
  const [isPracticeModalOpen, setIsPracticeModalOpen] = useState(false);
  const [isPracticeBusy, setIsPracticeBusy] = useState(false);
  const accessToken = useLearnerAuthStore((state) => state.accessToken.trim());
  const userId = useLearnerAuthStore((state) => state.user?._id ?? "");
  const toastError = useLearnerToastStore((state) => state.error);
  const toastSuccess = useLearnerToastStore((state) => state.success);
  const isAuthenticated =
    isAccessTokenActive(accessToken) && Boolean(userId.trim());
  const practiceCoursesQuery = usePublishedCoursesQuery({
    enabled: isPracticeModalOpen && isAuthenticated,
    limit: 100,
    staleTimeMs: CATALOG_QUERY_STALE_TIME_MS,
  });
  const [practiceLessons, setPracticeLessons] = useState<ILesson[]>([]);
  const [practiceVocabulary, setPracticeVocabulary] = useState<IVocabulary[]>(
    [],
  );
  const [isPracticeCatalogLoading, setIsPracticeCatalogLoading] =
    useState(false);
  const { updateContext } = useActivityTracking();

  useEffect(() => {
    const routeTab = params.lessonTab as StandardTab | undefined;
    const validTab = STANDARD_TABS.find((tab) => tab.key === routeTab)?.key;
    setActiveStandardTab(validTab ?? "vocabulary");
  }, [data.course.slug, data.lesson.order, params.lessonTab, setActiveStandardTab]);

  useEffect(() => {
    if (!params.lessonTab) {
      navigate(
        `/course/${data.course.slug}/lesson/${data.lesson.order}/${activeStandardTab}`,
        { replace: true },
      );
    }
  }, [
    activeStandardTab,
    data.course.slug,
    data.lesson.order,
    navigate,
    params.lessonTab,
  ]);

  const sortedLessons = useMemo(
    () => data.lessons.slice().sort((left, right) => left.order - right.order),
    [data.lessons],
  );
  const currentLessonIndex = sortedLessons.findIndex(
    (lesson) => lesson._id === data.lesson._id,
  );
  const nextLesson =
    currentLessonIndex >= 0 ? sortedLessons[currentLessonIndex + 1] : undefined;
  const activeTabIndex = STANDARD_TABS.findIndex(
    (tab) => tab.key === activeStandardTab,
  );
  const nextStandardTab =
    activeTabIndex >= 0 ? STANDARD_TABS[activeTabIndex + 1] : undefined;
  const nextStandardTabKey = nextStandardTab?.key;

  const exercisesQuery = useLessonExercisesFirestoreQuery(data.lesson._id, {
    initialData: data.exercises,
    staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
  });

  const vocabularyQuery = useLessonVocabularyFirestoreQuery(data.lesson._id, {
    initialData: data.vocabulary,
    staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
  });

  const readingsQuery = useLessonReadingsFirestoreQuery(data.lesson._id, {
    initialData: data.readings,
    staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    enabled: activeStandardTab === "reading",
  });

  const grammarQuery = useLessonGrammarFirestoreQuery(data.lesson._id, {
    initialData: data.grammar,
    staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    enabled: activeStandardTab === "grammar",
  });

  const charactersQuery = useLessonCharactersFirestoreQuery(data.lesson._id, {
    initialData: data.characters,
    staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    enabled: activeStandardTab === "characters",
  });

  const vocabularyFromFirestore = vocabularyQuery.data ?? [];
  const vocabulary =
    vocabularyFromFirestore.length > 0
      ? vocabularyFromFirestore
      : data.vocabulary;
  const readings = readingsQuery.data ?? data.readings ?? [];
  const grammar = grammarQuery.data ?? data.grammar ?? [];
  const characters = charactersQuery.data ?? data.characters ?? [];
  const exercises = exercisesQuery.data ?? data.exercises ?? [];

  useEffect(() => {
    if (!isPracticeModalOpen || !isAuthenticated) {
      return;
    }

    const courseIds = (practiceCoursesQuery.data ?? []).map(
      (course) => course._id,
    );
    if (courseIds.length < 1) {
      return;
    }

    let cancelled = false;
    setIsPracticeCatalogLoading(true);

    void Promise.all([
      fetchLessonsByCourseIds(courseIds),
      fetchVocabularyByCourseIds({
        courseIds,
        maxFetchPerCourse: null,
      }),
    ])
      .then(([lessons, vocabularyItems]) => {
        if (cancelled) {
          return;
        }

        const lessonsById = new Map(
          [data.lesson, ...lessons].map((lesson) => [lesson._id, lesson]),
        );
        const vocabularyById = new Map(
          [...vocabulary, ...vocabularyItems].map((item) => [item._id, item]),
        );
        setPracticeLessons(Array.from(lessonsById.values()));
        setPracticeVocabulary(Array.from(vocabularyById.values()));
      })
      .catch(() => {
        if (!cancelled) {
          setPracticeLessons([data.lesson]);
          setPracticeVocabulary(vocabulary);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsPracticeCatalogLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    data.lesson,
    isAuthenticated,
    isPracticeModalOpen,
    practiceCoursesQuery.data,
    vocabulary,
  ]);

  const practiceCourseOptions = useMemo(() => {
    const coursesById = new Map(
      (practiceCoursesQuery.data ?? []).map((course) => [course._id, course]),
    );
    coursesById.set(data.course._id, data.course);

    const courses = Array.from(coursesById.values());
    return courses.map((course) => ({
      id: course._id,
      label: `${course.version} · HSK ${course.level}: ${course.titleEn}`,
      level: course.level,
      order: course.order,
    }));
  }, [data.course, practiceCoursesQuery.data]);
  const practiceCourseMap = useMemo(() => {
    const coursesById = new Map(
      (practiceCoursesQuery.data ?? []).map((course) => [course._id, course]),
    );
    coursesById.set(data.course._id, data.course);
    return coursesById;
  }, [data.course, practiceCoursesQuery.data]);
  const practiceLessonOptions = useMemo(
    () =>
      practiceLessons.map((lesson) => {
        const course =
          typeof lesson.course === "string"
            ? practiceCourseMap.get(lesson.course)
            : lesson.course;
        const courseId =
          typeof lesson.course === "string" ? lesson.course : lesson.course._id;

        return {
          id: lesson._id,
          courseId,
          label: course
            ? `${course.version} · HSK ${course.level} · Lesson ${lesson.order}: ${lesson.titleEn}`
            : `Lesson ${lesson.order}: ${lesson.titleEn}`,
          order: lesson.order,
          courseLevel: course?.level,
          courseOrder: course?.order,
        };
      }),
    [practiceCourseMap, practiceLessons],
  );
  const practiceInitialDraft = useMemo(
    () => ({
      courseIds: [data.course._id],
      lessonSelectionMode: "single" as const,
      lessonIds: [data.lesson._id],
      targetCount: Math.max(1, vocabulary.length),
      direction: flashcardDirection,
    }),
    [data.course._id, data.lesson._id, flashcardDirection, vocabulary.length],
  );

  const createPractice = async (input: CreateVocabGymPracticeInput) => {
    if (!isAuthenticated) {
      toastError("Create failed", "Sign in is required to save practice.");
      return;
    }

    const courseIds = normalizeIdList(input.courseIds);
    const lessonIds = normalizeIdList(input.lessonIds);
    const lessonValidation = validatePracticeLessonSelection({
      selectedCourseIds: courseIds,
      lessonSelectionMode: input.lessonSelectionMode,
      lessonIds,
      lessonRangeStartId: input.lessonRangeStartId,
      lessonRangeEndId: input.lessonRangeEndId,
      availableLessons: practiceLessonOptions,
    });

    if (!lessonValidation.valid) {
      toastError("Create failed", lessonValidation.message);
      return;
    }

    const now = new Date().toISOString();
    const practice: IVocabGymPracticeConfig = {
      id: generatePracticeId(),
      name:
        sanitizePracticeName(input.name) ||
        buildPracticeAutoName({
          targetCount: input.targetCount,
          selectedCourseIds: courseIds,
          lessonSelectionMode: input.lessonSelectionMode,
          lessonIds,
          lessonRangeStartId: input.lessonRangeStartId,
          lessonRangeEndId: input.lessonRangeEndId,
          courseOptions: practiceCourseOptions,
          lessonOptions: practiceLessonOptions,
        }),
      targetCount: Math.max(1, Math.trunc(input.targetCount)),
      courseIds,
      lessonSelectionMode: input.lessonSelectionMode,
      lessonIds,
      lessonRangeStartId: input.lessonRangeStartId ?? null,
      lessonRangeEndId: input.lessonRangeEndId ?? null,
      orderMode: "random",
      direction: input.direction,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const availableVocabulary = filterPracticeVocabulary({
      practice,
      vocabularyPool: practiceVocabulary,
      lessonsPool: practiceLessons,
    });

    if (availableVocabulary.length < 1) {
      toastError(
        "Create failed",
        "No vocabulary is available in the selected course and lesson scope.",
      );
      return;
    }

    const nextPractice: IVocabGymPracticeConfig = {
      ...practice,
      targetCount: Math.min(
        availableVocabulary.length,
        Math.max(1, Math.trunc(input.targetCount)),
      ),
    };

    setIsPracticeBusy(true);
    try {
      const currentState = await preloadVocabGymCloudState({ userId });
      await patchVocabGymCloudState({
        userId,
        patch: {
          practices: [nextPractice, ...(currentState?.practices ?? [])].slice(
            0,
            30,
          ),
        },
      });
      setIsPracticeModalOpen(false);
      toastSuccess(
        "Practice created",
        `Saved ${nextPractice.targetCount} words.`,
      );
      navigate(`/vocab-gym/practice/${nextPractice.id}`);
    } catch (caughtError) {
      toastError(
        "Practice save failed",
        caughtError instanceof Error ? caughtError.message : "Could not save practice.",
      );
    } finally {
      setIsPracticeBusy(false);
    }
  };

  const progress = useLessonProgress({
    courseId: data.course._id,
    lessonId: data.lesson._id,
    activeStandardTab,
    exerciseCount: exercises.length,
  });

  useEffect(() => {
    updateContext({
      routePath: window.location.pathname,
      courseId: data.course._id,
      courseSlug: data.course.slug,
      lessonId: data.lesson._id,
      lessonOrder: data.lesson.order,
      lessonTitle: data.lesson.titleEn,
      section: activeStandardTab,
      sectionLabel:
        STANDARD_TABS.find((tab) => tab.key === activeStandardTab)?.label ??
        activeStandardTab,
    });
  }, [activeStandardTab, data.course, data.lesson, updateContext]);

  useEffect(() => {
    if (!nextStandardTabKey) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      preloadTabModule(nextStandardTabKey);

      if (nextStandardTabKey === "reading") {
        void preloadLessonReadings({
          lessonId: data.lesson._id,
          staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }

      if (nextStandardTabKey === "grammar") {
        void preloadLessonGrammar({
          lessonId: data.lesson._id,
          staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }

      if (nextStandardTabKey === "characters") {
        void preloadLessonCharacters({
          lessonId: data.lesson._id,
          staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }

      if (nextStandardTabKey === "exercises") {
        void preloadLessonExercises({
          lessonId: data.lesson._id,
          staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [data.lesson._id, nextStandardTabKey]);

  useEffect(() => {
    if (!nextLesson) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      // Prefetch the next lesson's entry tabs to make progression feel instant.
      void preloadLessonVocabulary({
        lessonId: nextLesson._id,
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });
      void preloadLessonExercises({
        lessonId: nextLesson._id,
        staleTimeMs: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });
    }, 500);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [nextLesson?._id]);

  useEffect(() => {
    stopAllAudioPlayback(true);
  }, [activeStandardTab, data.lesson._id]);

  useEffect(
    () => () => {
      stopAllAudioPlayback(true);
    },
    [],
  );

  useEffect(() => {
    previousCompletedTabsRef.current = new Set(progress.completedTabs);
  }, [data.lesson._id]);

  useEffect(() => {
    const tabContent = tabContentRef.current;
    if (!tabContent || prefersReducedMotion()) {
      return;
    }

    const motionItems = Array.from(
      tabContent.querySelectorAll<HTMLElement>("[data-tab-motion-item]"),
    );
    if (motionItems.length === 0) {
      return;
    }

    gsap.killTweensOf(motionItems);

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    timeline.fromTo(
      motionItems,
      {
        autoAlpha: 0,
        y: 14,
      },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.42,
        stagger: 0.06,
        clearProps: "transform,opacity,visibility",
      },
    );

    return () => {
      timeline.kill();
    };
  }, [activeStandardTab, data.lesson._id]);

  useEffect(() => {
    const chip = activeTabStatusRef.current;
    if (!chip || !progress.isActiveTabCompleted || prefersReducedMotion()) {
      return;
    }

    gsap.killTweensOf(chip);

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    timeline.fromTo(
      chip,
      {
        scale: 0.92,
        y: 4,
      },
      {
        scale: 1,
        y: 0,
        duration: 0.42,
        ease: "back.out(1.65)",
      },
    );

    timeline.fromTo(
      chip,
      {
        boxShadow: "0 0 0 0 rgba(16,185,129,0.45)",
      },
      {
        boxShadow: "0 0 0 14px rgba(16,185,129,0)",
        duration: 0.5,
        ease: "power2.out",
      },
      0,
    );

    return () => {
      timeline.kill();
    };
  }, [activeStandardTab, progress.isActiveTabCompleted]);

  useEffect(() => {
    const previousCompletedTabs = previousCompletedTabsRef.current;
    const currentCompletedTabs = new Set(progress.completedTabs);
    const newCompletedTabs = progress.completedTabs.filter(
      (tab) => !previousCompletedTabs.has(tab),
    );

    previousCompletedTabsRef.current = currentCompletedTabs;

    if (newCompletedTabs.length === 0 || prefersReducedMotion()) {
      return;
    }

    const targets = newCompletedTabs
      .map((tab) => tabButtonRefs.current[tab])
      .filter((element): element is HTMLButtonElement => Boolean(element));

    if (targets.length === 0) {
      return;
    }

    gsap.killTweensOf(targets);

    const timeline = gsap.timeline({
      defaults: {
        ease: "power3.out",
      },
    });

    timeline.fromTo(
      targets,
      {
        scale: 0.88,
        y: 3,
      },
      {
        scale: 1,
        y: 0,
        duration: 0.46,
        stagger: 0.06,
        ease: "back.out(2)",
      },
    );

    timeline.fromTo(
      targets,
      {
        boxShadow: "0 0 0 0 rgba(16,185,129,0.42)",
      },
      {
        boxShadow: "0 0 0 16px rgba(16,185,129,0)",
        duration: 0.58,
        stagger: 0.06,
        ease: "power2.out",
      },
      0,
    );

    return () => {
      timeline.kill();
    };
  }, [progress.completedTabs]);

  const scrollToLessonContentTop = () => {
    smoothScrollToElement(lessonContentTopRef.current, {
      offsetTop: 88,
    });
  };

  const handleTabSwitch = (nextTab: StandardTabItem["key"]) => {
    if (activeStandardTab === nextTab) {
      return;
    }

    setActiveStandardTab(nextTab);
    navigate(
      `/course/${data.course.slug}/lesson/${data.lesson.order}/${nextTab}`,
    );
    if (nextTab === "flashcards") {
      smoothScrollToElement(tabContentRef.current, { offsetTop: 80 });
    } else {
      scrollToLessonContentTop();
    }
  };

  const markFlowStepProgress = () => {
    progress.markActiveTabComplete({ silent: true });
  };

  const handleAdvanceToNextTab = () => {
    if (!nextStandardTab) {
      return;
    }

    markFlowStepProgress();
    setActiveStandardTab(nextStandardTab.key);
    navigate(
      `/course/${data.course.slug}/lesson/${data.lesson.order}/${nextStandardTab.key}`,
    );
    scrollToLessonContentTop();
  };

  const handleCompleteLessonAndContinue = () => {
    markFlowStepProgress();
    progress.markLessonComplete({ source: "auto-next" });
    stopAllAudioPlayback(true);

    if (nextLesson) {
      setActiveStandardTab("vocabulary");
      navigate(`/course/${data.course.slug}/lesson/${nextLesson.order}`);
    }
  };

  return (
    <div className="grid min-w-0 gap-5">
      <div data-motion-item>
        <LessonHeader
          course={data.course}
          lesson={data.lesson}
          progress={progress}
        />
      </div>

      <section
        className="grid gap-3 rounded-md border border-stone-200/80 bg-white/90 p-4 shadow-sm sm:p-5 dark:border-border dark:bg-card/90"
        data-motion-item
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="shrink-0 whitespace-nowrap text-lg font-black tracking-tight text-stone-900 sm:text-xl dark:text-foreground">
            Jump to lesson
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden rounded-md border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700 sm:inline-flex dark:border-border dark:bg-muted dark:text-foreground">
              {data.lessons.length} lessons
            </span>
            <Link
              aria-label={`Open HSK ${data.course.level} test papers`}
              title={`Open HSK ${data.course.level} test papers`}
              className="test-paper-tab group inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2.5 text-[11px] font-black uppercase tracking-[0.1em] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-600"
              to={`/course/${data.course.slug}/test-papers`}
              onMouseEnter={() => {
                preloadLearningRoute(`/course/${data.course.slug}/test-papers`);
              }}
              onFocus={() => {
                preloadLearningRoute(`/course/${data.course.slug}/test-papers`);
              }}
            >
              <FileText
                size={12}
                aria-hidden
                className="hidden min-[360px]:block"
              />
              Test Paper
            </Link>
          </div>
        </div>

        <div className="custom-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-sm text-stone-600 dark:text-muted-foreground">
            Jump to lesson:
          </span>
          {data.lessons.map((lesson) => (
            <Link
              key={lesson._id}
              className={[
                "inline-flex h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5",
                lesson._id === data.lesson._id
                  ? "border-blue-300 bg-blue-100 text-blue-800 ring-2 ring-blue-200 dark:border-blue-500/50 dark:bg-blue-500/24 dark:text-blue-200 dark:ring-blue-500/30"
                  : "border-stone-200 bg-white text-stone-700 hover:border-blue-200 hover:bg-blue-50/70 hover:text-blue-700 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-blue-500/45 dark:hover:bg-blue-500/18 dark:hover:text-blue-200",
              ].join(" ")}
              to={`/course/${data.course.slug}/lesson/${lesson.order}`}
            >
              {lesson.order}
            </Link>
          ))}
        </div>
      </section>

      <div
        ref={lessonContentTopRef}
        className="scroll-mt-20 custom-scrollbar flex gap-2 overflow-x-auto rounded-md border border-slate-200 bg-linear-to-r from-white via-slate-50 to-teal-50/50 p-3 shadow-sm dark:border-border dark:from-slate-800 dark:via-slate-800/95 dark:to-teal-950/25"
        data-motion-item
      >
        {STANDARD_TABS.map((tab) => (
          <LessonTabButton
            key={tab.key}
            tab={tab}
            active={activeStandardTab === tab.key}
            completed={progress.completedTabs.includes(tab.key)}
            onClick={() => handleTabSwitch(tab.key)}
            buttonRef={(element) => {
              tabButtonRefs.current[tab.key] = element;
            }}
          />
        ))}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200/80 bg-white/90 p-3 shadow-sm dark:border-border dark:bg-card/90"
        data-motion-item
      >
        <span
          ref={activeTabStatusRef}
          className={[
            "inline-flex h-9 items-center rounded-md border px-3 text-xs font-semibold transition-colors duration-200",
            progress.isActiveTabCompleted
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/45 dark:bg-emerald-500/18 dark:text-emerald-200"
              : "border-stone-200 bg-stone-100 text-stone-700 dark:border-border dark:bg-muted dark:text-foreground",
          ].join(" ")}
        >
          {progress.isActiveTabCompleted
            ? `${progress.activeTabLabel} complete`
            : `${progress.activeTabLabel} will be marked complete via bottom flow button`}
        </span>

        <span className="inline-flex h-9 items-center rounded-md border border-stone-200 bg-stone-100 px-3 text-xs font-semibold text-stone-700 dark:border-border dark:bg-muted dark:text-foreground">
          Use the bottom flow button in each section to continue
        </span>
      </div>

      <div
        ref={tabContentRef}
        key={`${data.lesson._id}:${activeStandardTab}`}
        className="grid min-w-0 gap-4"
        data-motion-item
      >
        {activeStandardTab === "vocabulary" ||
        activeStandardTab === "reading" ||
        activeStandardTab === "grammar" ? (
          <ExerciseStickyControlBar
            toggles={[
              {
                id: "lesson-pinyin",
                label: "Pinyin",
                checked: showPinyin,
                onToggle: () => setShowPinyin(!showPinyin),
              },
              {
                id: "lesson-english",
                label: "English",
                checked: showEnglish,
                onToggle: () => setShowEnglish(!showEnglish),
              },
              {
                id: "lesson-tone-colors",
                label: "Tone colors",
                checked: toneColors,
                onToggle: () => setToneColors(!toneColors),
              },
            ]}
            textSizeControl={
              activeStandardTab === "reading"
                ? {
                    value: readingTextSize,
                    min: 24,
                    max: 64,
                    onChange: setReadingTextSize,
                  }
                : undefined
            }
          />
        ) : null}

        {activeStandardTab === "vocabulary" ? (
          <div data-tab-motion-item>
            <Suspense fallback={<TabLoadingFallback label="vocabulary" />}>
              {vocabularyQuery.isFetching && vocabulary.length === 0 ? (
                <TabLoadingFallback label="vocabulary" />
              ) : (
                <LazyVocabularyTab
                  vocabulary={vocabulary}
                  onCreatePractice={() => setIsPracticeModalOpen(true)}
                />
              )}
            </Suspense>
          </div>
        ) : null}
        {activeStandardTab === "reading" ? (
          <div data-tab-motion-item>
            <Suspense fallback={<TabLoadingFallback label="reading" />}>
              {readingsQuery.isFetching && readings.length === 0 ? (
                <TabLoadingFallback label="reading" />
              ) : (
                <LazyReadingTab
                  readings={readings}
                  nextSectionLabel={nextStandardTab?.label}
                  onMarkStepComplete={markFlowStepProgress}
                  onAdvanceToNextSection={handleAdvanceToNextTab}
                  onRequestScrollToTop={scrollToLessonContentTop}
                />
              )}
            </Suspense>
          </div>
        ) : null}
        {activeStandardTab === "grammar" ? (
          <div data-tab-motion-item>
            <Suspense fallback={<TabLoadingFallback label="grammar" />}>
              {grammarQuery.isFetching && grammar.length === 0 ? (
                <TabLoadingFallback label="grammar" />
              ) : (
                <LazyGrammarTab
                  grammar={grammar}
                  courseId={data.course._id}
                  lessonId={data.lesson._id}
                />
              )}
            </Suspense>
          </div>
        ) : null}
        {activeStandardTab === "characters" ? (
          <div data-tab-motion-item>
            <Suspense fallback={<TabLoadingFallback label="characters" />}>
              {charactersQuery.isFetching && characters.length === 0 ? (
                <TabLoadingFallback label="characters" />
              ) : (
                <LazyCharactersTab characters={characters} />
              )}
            </Suspense>
          </div>
        ) : null}
        {activeStandardTab === "flashcards" ? (
          <div data-tab-motion-item className="grid gap-3">
            <FlashcardDirectionSelector
              value={flashcardDirection}
              onChange={setFlashcardDirection}
            />
            <Suspense fallback={<TabLoadingFallback label="flashcards" />}>
              <LazyFlashcardsTab
                vocabulary={vocabulary}
                courseId={data.course._id}
                lessonId={data.lesson._id}
                direction={flashcardDirection}
                onCreatePractice={() => setIsPracticeModalOpen(true)}
              />
            </Suspense>
          </div>
        ) : null}
        {activeStandardTab === "exercises" ? (
          <div className="min-w-0" data-tab-motion-item>
            <Suspense fallback={<TabLoadingFallback label="exercises" />}>
              {exercisesQuery.isFetching && exercises.length === 0 ? (
                <TabLoadingFallback label="exercises" />
              ) : (
                <LazyExercisesTab
                  exercises={exercises}
                  courseId={data.course._id}
                  lessonId={data.lesson._id}
                  lessonListeningAudioUrls={data.lesson.listeningAudioUrls}
                  lessonListeningAudioUrl={data.lesson.listeningAudioUrl}
                  lessonTitleZh={data.lesson.titleZh}
                  onMarkStepComplete={markFlowStepProgress}
                  onCompleteLessonAndContinue={handleCompleteLessonAndContinue}
                  completionActionLabel={
                    nextLesson
                      ? `Complete lesson and continue to lesson ${nextLesson.order}`
                      : "Complete lesson"
                  }
                  completionActionDescription={
                    nextLesson
                      ? "This records completion and opens the next lesson."
                      : "This records completion for the final lesson."
                  }
                  isCompletingLesson={progress.isMarkingComplete}
                  onRequestScrollToTop={scrollToLessonContentTop}
                  initialSection={params.exerciseSection}
                  onSectionChange={(section) => {
                    navigate(
                      `/course/${data.course.slug}/lesson/${data.lesson.order}/exercises/${section.toLowerCase()}`,
                    );
                  }}
                />
              )}
            </Suspense>
          </div>
        ) : null}

        {activeStandardTab !== "reading" &&
        activeStandardTab !== "exercises" ? (
          <div data-tab-motion-item data-scroll-motion>
            <LessonFlowAction
              title={`Ready for ${nextStandardTab?.label ?? "completion"}?`}
              description={
                nextStandardTab
                  ? `This marks ${progress.activeTabLabel} complete in your progress, then opens ${nextStandardTab.label}.`
                  : "This marks your current section as complete."
              }
              ctaLabel={
                nextStandardTab
                  ? `Next section: ${nextStandardTab.label}`
                  : "Section completed"
              }
              onCtaClick={handleAdvanceToNextTab}
              disabled={!nextStandardTab}
            />
          </div>
        ) : null}
      </div>

      <VocabGymCreatePracticeModal
        open={isPracticeModalOpen}
        busy={isPracticeBusy}
        loadedVocabularyCourseIds={
          !isPracticeCatalogLoading
            ? (practiceCoursesQuery.data ?? []).map((course) => course._id)
            : []
        }
        initialDraft={practiceInitialDraft}
        courseOptions={practiceCourseOptions}
        lessonOptions={practiceLessonOptions}
        lessons={practiceLessons}
        vocabulary={practiceVocabulary}
        onClose={() => setIsPracticeModalOpen(false)}
        onCreate={createPractice}
      />
    </div>
  );
}
