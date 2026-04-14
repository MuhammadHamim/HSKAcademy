import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchFirestoreCourseProgressSummary,
  markFirestoreLessonCompleteProgress,
  trackFirestoreLessonTabProgress,
} from "@/features/progress/services/firestore-progress.service";
import type { StandardTab } from "@/stores/lessonPreferences.store";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import {
  getLessonProgressScopeKey,
  useLessonProgressStore,
} from "@/stores/lessonProgress.store";

const TRACKABLE_STANDARD_TABS: StandardTab[] = [
  "vocabulary",
  "reading",
  "grammar",
  "characters",
  "flashcards",
  "exercises",
];

const REQUIRED_COMPLETION_TABS: StandardTab[] = [
  "vocabulary",
  "reading",
  "grammar",
  "exercises",
];

const TAB_LABEL_BY_KEY: Record<StandardTab, string> = {
  vocabulary: "Vocabulary",
  reading: "Reading",
  grammar: "Grammar",
  characters: "Characters",
  flashcards: "Flashcards",
  exercises: "Exercises",
};

const EMPTY_COMPLETED_TABS: string[] = [];

type UseLessonProgressArgs = {
  courseId: string;
  lessonId: string;
  activeStandardTab: StandardTab;
  exerciseCount?: number;
};

type RemoteCourseProgressSummary = Awaited<
  ReturnType<typeof fetchFirestoreCourseProgressSummary>
>;

export function useLessonProgress({
  courseId,
  lessonId,
  activeStandardTab,
  exerciseCount = 0,
}: UseLessonProgressArgs) {
  const remoteSummaryRequestIdRef = useRef(0);
  const toastSuccess = useLearnerToastStore((state) => state.success);
  const toastError = useLearnerToastStore((state) => state.error);
  const authUserId = useLearnerAuthStore((state) => state.user?._id ?? "");
  const scopeKey = useMemo(
    () => getLessonProgressScopeKey(courseId, lessonId),
    [courseId, lessonId],
  );
  const [remoteProgressSummary, setRemoteProgressSummary] =
    useState<RemoteCourseProgressSummary | null>(null);
  const [isRemoteProgressFetching, setIsRemoteProgressFetching] =
    useState(false);
  const [isTrackingTabSync, setIsTrackingTabSync] = useState(false);
  const [isLessonCompleteSync, setIsLessonCompleteSync] = useState(false);
  const localCompletedTabs = useLessonProgressStore(
    (state) => state.completedTabsByScope[scopeKey] ?? EMPTY_COMPLETED_TABS,
  );
  const hydrateScope = useLessonProgressStore((state) => state.hydrateScope);
  const markTabCompleted = useLessonProgressStore(
    (state) => state.markTabCompleted,
  );
  const localCompletedAt = useLessonProgressStore(
    (state) => state.completedAtByScope[scopeKey],
  );
  const markLessonCompleted = useLessonProgressStore(
    (state) => state.markLessonCompleted,
  );

  useEffect(() => {
    hydrateScope(courseId, lessonId);
  }, [courseId, hydrateScope, lessonId]);

  const refreshRemoteProgressSummary = useCallback(async () => {
    if (!authUserId) {
      setRemoteProgressSummary(null);
      setIsRemoteProgressFetching(false);
      return;
    }

    const requestId = remoteSummaryRequestIdRef.current + 1;
    remoteSummaryRequestIdRef.current = requestId;
    setIsRemoteProgressFetching(true);

    try {
      const summary = await fetchFirestoreCourseProgressSummary(
        courseId,
        authUserId,
      );

      if (remoteSummaryRequestIdRef.current === requestId) {
        setRemoteProgressSummary(summary);
      }
    } catch {
      // Keep existing remote snapshot and rely on local progress until next sync.
    } finally {
      if (remoteSummaryRequestIdRef.current === requestId) {
        setIsRemoteProgressFetching(false);
      }
    }
  }, [authUserId, courseId]);

  useEffect(() => {
    void refreshRemoteProgressSummary();

    return () => {
      remoteSummaryRequestIdRef.current += 1;
    };
  }, [refreshRemoteProgressSummary]);

  const syncTabProgress = useCallback(
    async (tab: StandardTab) => {
      if (!authUserId) {
        return;
      }

      setIsTrackingTabSync(true);

      try {
        await trackFirestoreLessonTabProgress(
          {
            course: courseId,
            lesson: lessonId,
            tab,
            completed: true,
          },
          authUserId,
        );

        await refreshRemoteProgressSummary();
      } catch {
        toastError(
          "Section sync delayed",
          "Your section checkpoint is saved locally and will sync automatically.",
        );
      } finally {
        setIsTrackingTabSync(false);
      }
    },
    [authUserId, courseId, lessonId, refreshRemoteProgressSummary, toastError],
  );

  const syncLessonCompleteProgress = useCallback(async () => {
    if (!authUserId) {
      return;
    }

    setIsLessonCompleteSync(true);

    try {
      await markFirestoreLessonCompleteProgress(
        {
          course: courseId,
          lesson: lessonId,
          completed: true,
        },
        authUserId,
      );

      await refreshRemoteProgressSummary();
    } catch {
      toastError(
        "Could not sync completion",
        "Your lesson is marked locally. It will sync when connection is stable.",
      );
    } finally {
      setIsLessonCompleteSync(false);
    }
  }, [
    authUserId,
    courseId,
    lessonId,
    refreshRemoteProgressSummary,
    toastError,
  ]);

  const remoteLesson = useMemo(
    () =>
      remoteProgressSummary?.lessons?.find(
        (lesson) => lesson.lesson === lessonId,
      ),
    [lessonId, remoteProgressSummary],
  );

  const remoteCompletedTabs = useMemo(() => {
    return remoteLesson?.completedTabs ?? [];
  }, [remoteLesson]);

  const remoteCompletedAt = remoteLesson?.markedCompleteAt;

  const completedSet = useMemo(() => {
    const set = new Set<string>(localCompletedTabs);

    for (const tab of remoteCompletedTabs) {
      set.add(tab);
    }

    return set;
  }, [localCompletedTabs, remoteCompletedTabs]);

  const completedTabs = useMemo(
    () => TRACKABLE_STANDARD_TABS.filter((tab) => completedSet.has(tab)),
    [completedSet],
  );

  const completedCount = completedTabs.length;
  const total = TRACKABLE_STANDARD_TABS.length;
  const percent = Math.round((completedCount / total) * 100);
  const lessonCompletedAt = localCompletedAt ?? remoteCompletedAt;

  const requiredTabsCompleted = REQUIRED_COMPLETION_TABS.filter((tab) =>
    completedSet.has(tab),
  ).length;
  const requiredTabsTotal = REQUIRED_COMPLETION_TABS.length;
  const answeredExercises = remoteLesson?.answeredExercises ?? 0;
  const requiredAnsweredExercises =
    exerciseCount > 0
      ? Math.min(exerciseCount, Math.max(1, Math.ceil(exerciseCount * 0.4)))
      : 0;
  const exerciseRequirementMet =
    requiredAnsweredExercises === 0 ||
    answeredExercises >= requiredAnsweredExercises;
  const requiredTabsMet = requiredTabsCompleted >= requiredTabsTotal;
  const isVerifiedComplete = requiredTabsMet && exerciseRequirementMet;

  const canMarkComplete = !Boolean(lessonCompletedAt);

  const markTabComplete = (
    tab: StandardTab,
    options?: {
      silent?: boolean;
    },
  ) => {
    if (completedSet.has(tab)) {
      return;
    }

    markTabCompleted(courseId, lessonId, tab);

    if (!options?.silent) {
      toastSuccess(
        "Section checkpoint saved",
        `${TAB_LABEL_BY_KEY[tab]} marked complete.`,
      );
    }

    if (authUserId) {
      void syncTabProgress(tab);
    }
  };

  const markActiveTabComplete = (options?: { silent?: boolean }) => {
    markTabComplete(activeStandardTab, options);
  };

  const markLessonComplete = (options?: {
    source?: "manual" | "auto-next";
  }) => {
    if (lessonCompletedAt) {
      return;
    }

    const completedAt = new Date().toISOString();
    markLessonCompleted(courseId, lessonId, completedAt);

    if (options?.source === "auto-next") {
      toastSuccess(
        isVerifiedComplete
          ? "Lesson verified and completed"
          : "Lesson auto-marked complete",
        isVerifiedComplete
          ? "All required checkpoints were met before moving on."
          : "Marked complete while moving to the next lesson.",
      );
    } else {
      toastSuccess(
        isVerifiedComplete
          ? "Lesson verified complete"
          : "Lesson marked complete",
        isVerifiedComplete
          ? "Required tabs and exercise threshold are complete."
          : "Completion was recorded manually.",
      );
    }

    if (authUserId) {
      void syncLessonCompleteProgress();
    }
  };

  const activeTabLabel = TAB_LABEL_BY_KEY[activeStandardTab];
  const isActiveTabCompleted = completedSet.has(activeStandardTab);

  return {
    percent,
    completedCount,
    total,
    isSyncing:
      isRemoteProgressFetching || isTrackingTabSync || isLessonCompleteSync,
    lessonCompletedAt,
    canMarkComplete,
    isMarkingComplete: isLessonCompleteSync,
    activeTabLabel,
    isActiveTabCompleted,
    completedTabs,
    completionVerification: {
      requiredTabsCompleted,
      requiredTabsTotal,
      answeredExercises,
      requiredAnsweredExercises,
      isVerifiedComplete,
    },
    markTabComplete,
    markActiveTabComplete,
    markLessonComplete,
  };
}
