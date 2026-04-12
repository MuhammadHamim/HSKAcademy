import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  lessonCharactersQueryOptions,
  lessonExercisesQueryOptions,
  lessonGrammarQueryOptions,
  lessonReadingsQueryOptions,
  lessonVocabularyQueryOptions,
} from "@repo/queries";
import { Link, useLoaderData, useNavigate } from "react-router";
import {
  BookOpenText,
  Brain,
  Languages,
  LibraryBig,
  PenSquare,
  type LucideIcon,
} from "lucide-react";
import { useLessonPreferencesStore } from "@/stores/lessonPreferences.store";
import type { LessonLoaderData } from "./lesson.types";
import { LessonHeader } from "./LessonHeader";
import { useLessonProgress } from "../hooks/useLessonProgress";
import { LessonFlowAction } from "./LessonFlowAction";
import { LESSON_CONTENT_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import { stopAllAudioPlayback } from "@/lib/audio";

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
    tone: "from-[#eaf8ff] to-[#d8f0ff] dark:from-[#12283b] dark:to-[#12344a]",
  },
  {
    key: "grammar",
    label: "Grammar",
    icon: Languages,
    tone: "from-[#ecfbf7] to-[#ddf6ef] dark:from-[#12342c] dark:to-[#154238]",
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
    tone: "from-[#ebf9f1] to-[#dcf4e8] dark:from-[#12352d] dark:to-[#154439]",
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
  onClick,
}: {
  tab: StandardTabItem;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = tab.icon as LucideIcon;

  return (
    <button
      type="button"
      className={[
        "group relative inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-semibold transition-all duration-200 cursor-pointer",
        active
          ? "border-blue-300 bg-linear-to-r from-sky-100 to-blue-100 text-blue-800 ring-2 ring-blue-200 shadow-sm dark:border-blue-500/55 dark:from-blue-500/30 dark:to-cyan-500/25 dark:text-blue-100 dark:ring-blue-500/35"
          : `border-stone-200 bg-linear-to-r ${tab.tone} text-stone-700 hover:-translate-y-0.5 hover:border-blue-300 hover:text-blue-700 hover:shadow-sm dark:border-border dark:text-foreground dark:hover:border-blue-500/45 dark:hover:bg-blue-500/16 dark:hover:text-blue-200`,
      ].join(" ")}
      onClick={onClick}
    >
      <Icon size={14} aria-hidden />
      {tab.label}
      {active ? (
        <span className="absolute inset-x-1 -bottom-1.5 h-0.5 rounded-md bg-blue-500" />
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

export function LessonPage() {
  const data = useLoaderData() as LessonLoaderData;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const lessonContentTopRef = useRef<HTMLDivElement | null>(null);
  const activeStandardTab = useLessonPreferencesStore(
    (state) => state.activeStandardTab,
  );
  const setActiveStandardTab = useLessonPreferencesStore(
    (state) => state.setActiveStandardTab,
  );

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

  const exercisesQuery = useQuery({
    ...lessonExercisesQueryOptions(data.lesson._id),
    staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    enabled: true,
  });

  const readingsQuery = useQuery({
    ...lessonReadingsQueryOptions(data.lesson._id),
    staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    enabled: activeStandardTab === "reading",
  });

  const grammarQuery = useQuery({
    ...lessonGrammarQueryOptions(data.lesson._id),
    staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    enabled: activeStandardTab === "grammar",
  });

  const charactersQuery = useQuery({
    ...lessonCharactersQueryOptions(data.lesson._id),
    staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
    enabled: activeStandardTab === "characters",
  });

  const readings = readingsQuery.data ?? data.readings ?? [];
  const grammar = grammarQuery.data ?? data.grammar ?? [];
  const characters = charactersQuery.data ?? data.characters ?? [];
  const exercises = exercisesQuery.data ?? data.exercises ?? [];

  const progress = useLessonProgress({
    courseId: data.course._id,
    lessonId: data.lesson._id,
    activeStandardTab,
    exerciseCount: exercises.length,
  });

  useEffect(() => {
    if (!nextStandardTabKey) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      preloadTabModule(nextStandardTabKey);

      if (nextStandardTabKey === "reading") {
        void queryClient.prefetchQuery({
          ...lessonReadingsQueryOptions(data.lesson._id),
          staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }

      if (nextStandardTabKey === "grammar") {
        void queryClient.prefetchQuery({
          ...lessonGrammarQueryOptions(data.lesson._id),
          staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }

      if (nextStandardTabKey === "characters") {
        void queryClient.prefetchQuery({
          ...lessonCharactersQueryOptions(data.lesson._id),
          staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }

      if (nextStandardTabKey === "exercises") {
        void queryClient.prefetchQuery({
          ...lessonExercisesQueryOptions(data.lesson._id),
          staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
        });
      }
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [data.lesson._id, nextStandardTabKey, queryClient]);

  useEffect(() => {
    if (!nextLesson) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      // Prefetch the next lesson's entry tabs to make progression feel instant.
      void queryClient.prefetchQuery({
        ...lessonVocabularyQueryOptions(nextLesson._id),
        staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });
      void queryClient.prefetchQuery({
        ...lessonExercisesQueryOptions(nextLesson._id),
        staleTime: LESSON_CONTENT_QUERY_STALE_TIME_MS,
      });
    }, 500);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [nextLesson?._id, queryClient]);

  useEffect(() => {
    stopAllAudioPlayback(true);
  }, [activeStandardTab, data.lesson._id]);

  useEffect(
    () => () => {
      stopAllAudioPlayback(true);
    },
    [],
  );

  const scrollToLessonContentTop = () => {
    lessonContentTopRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handleTabSwitch = (nextTab: StandardTabItem["key"]) => {
    if (activeStandardTab === nextTab) {
      return;
    }

    setActiveStandardTab(nextTab);
    scrollToLessonContentTop();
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
    scrollToLessonContentTop();
  };

  const handleCompleteLessonAndContinue = () => {
    markFlowStepProgress();
    progress.markLessonComplete({ source: "auto-next" });
    stopAllAudioPlayback(true);

    if (nextLesson) {
      navigate(`/course/${data.course.slug}/lesson/${nextLesson.order}`);
    }
  };

  return (
    <div className="grid gap-5">
      <LessonHeader
        course={data.course}
        lesson={data.lesson}
        progress={progress}
      />

      <section className="grid gap-3 rounded-md border border-stone-200/80 bg-white/90 p-4 shadow-sm sm:p-5 dark:border-border dark:bg-card/90">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-black tracking-tight text-stone-900 dark:text-foreground">
            Jump to lesson
          </h2>
          <span className="inline-flex rounded-md border border-stone-200 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700 dark:border-border dark:bg-muted dark:text-foreground">
            {data.lessons.length} lessons
          </span>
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
        className="scroll-mt-20 custom-scrollbar flex gap-2 overflow-x-auto rounded-md border border-stone-200/80 bg-linear-to-r from-white via-sky-50/50 to-blue-50/55 p-3 shadow-sm sm:flex-wrap sm:overflow-visible dark:border-border dark:from-slate-950 dark:via-blue-950/40 dark:to-cyan-950/35"
      >
        {STANDARD_TABS.map((tab) => (
          <LessonTabButton
            key={tab.key}
            tab={tab}
            active={activeStandardTab === tab.key}
            onClick={() => handleTabSwitch(tab.key)}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200/80 bg-white/90 p-3 shadow-sm dark:border-border dark:bg-card/90">
        <span className="inline-flex h-9 items-center rounded-md border border-stone-200 bg-stone-100 px-3 text-xs font-semibold text-stone-700 dark:border-border dark:bg-muted dark:text-foreground">
          {progress.isActiveTabCompleted
            ? `${progress.activeTabLabel} complete`
            : `${progress.activeTabLabel} will be marked complete via bottom flow button`}
        </span>

        <span className="inline-flex h-9 items-center rounded-md border border-stone-200 bg-stone-100 px-3 text-xs font-semibold text-stone-700 dark:border-border dark:bg-muted dark:text-foreground">
          Use the bottom flow button in each section to continue
        </span>
      </div>

      {activeStandardTab === "vocabulary" ? (
        <Suspense fallback={<TabLoadingFallback label="vocabulary" />}>
          <LazyVocabularyTab vocabulary={data.vocabulary} />
        </Suspense>
      ) : null}
      {activeStandardTab === "reading" ? (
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
      ) : null}
      {activeStandardTab === "grammar" ? (
        <Suspense fallback={<TabLoadingFallback label="grammar" />}>
          {grammarQuery.isFetching && grammar.length === 0 ? (
            <TabLoadingFallback label="grammar" />
          ) : (
            <LazyGrammarTab grammar={grammar} />
          )}
        </Suspense>
      ) : null}
      {activeStandardTab === "characters" ? (
        <Suspense fallback={<TabLoadingFallback label="characters" />}>
          {charactersQuery.isFetching && characters.length === 0 ? (
            <TabLoadingFallback label="characters" />
          ) : (
            <LazyCharactersTab characters={characters} />
          )}
        </Suspense>
      ) : null}
      {activeStandardTab === "flashcards" ? (
        <Suspense fallback={<TabLoadingFallback label="flashcards" />}>
          <LazyFlashcardsTab
            vocabulary={data.vocabulary}
            courseId={data.course._id}
            lessonId={data.lesson._id}
          />
        </Suspense>
      ) : null}
      {activeStandardTab === "exercises" ? (
        <Suspense fallback={<TabLoadingFallback label="exercises" />}>
          {exercisesQuery.isFetching && exercises.length === 0 ? (
            <TabLoadingFallback label="exercises" />
          ) : (
            <LazyExercisesTab
              exercises={exercises}
              courseId={data.course._id}
              lessonId={data.lesson._id}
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
            />
          )}
        </Suspense>
      ) : null}

      {activeStandardTab !== "reading" && activeStandardTab !== "exercises" ? (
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
      ) : null}
    </div>
  );
}
