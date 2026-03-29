import { useEffect, useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  fetchCourseProgressSummary,
  markLessonCompleteProgress,
  trackLessonTabProgress,
} from "@repo/queries";
import type { StandardTab } from "@/stores/lessonPreferences.store";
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

const ACCESS_TOKEN_KEYS = [
  "hsk_learner_access_token",
  "hsk_access_token",
  "accessToken",
];

const EMPTY_COMPLETED_TABS: string[] = [];

function getAccessTokenFromStorage(): string | undefined {
  if (typeof window === "undefined") return undefined;

  for (const key of ACCESS_TOKEN_KEYS) {
    const value = window.localStorage.getItem(key);
    if (value && value.trim()) return value;
  }

  return undefined;
}

type UseLessonProgressArgs = {
  courseId: string;
  lessonId: string;
  activeStandardTab: StandardTab;
};

export function useLessonProgress({
  courseId,
  lessonId,
  activeStandardTab,
}: UseLessonProgressArgs) {
  const toastSuccess = useLearnerToastStore((state) => state.success);
  const toastError = useLearnerToastStore((state) => state.error);
  const accessToken = getAccessTokenFromStorage();
  const scopeKey = useMemo(
    () => getLessonProgressScopeKey(courseId, lessonId),
    [courseId, lessonId],
  );
  const localCompletedTabs = useLessonProgressStore(
    (state) => state.completedTabsByScope[scopeKey] ?? EMPTY_COMPLETED_TABS,
  );
  const hydrateScope = useLessonProgressStore((state) => state.hydrateScope);
  const markTabCompleted = useLessonProgressStore(
    (state) => state.markTabCompleted,
  );
  const mergeCompletedTabs = useLessonProgressStore(
    (state) => state.mergeCompletedTabs,
  );
  const localCompletedAt = useLessonProgressStore(
    (state) => state.completedAtByScope[scopeKey],
  );
  const markLessonCompleted = useLessonProgressStore(
    (state) => state.markLessonCompleted,
  );
  const mergeLessonCompletion = useLessonProgressStore(
    (state) => state.mergeLessonCompletion,
  );

  useEffect(() => {
    hydrateScope(courseId, lessonId);
  }, [courseId, hydrateScope, lessonId]);

  const progressQuery = useQuery({
    queryKey: ["lesson-progress-summary", courseId, accessToken ?? "anonymous"],
    queryFn: () => fetchCourseProgressSummary(courseId, accessToken),
    enabled: Boolean(accessToken),
    staleTime: 30_000,
  });

  const trackProgressMutation = useMutation({
    mutationFn: (tab: StandardTab) =>
      trackLessonTabProgress(
        {
          course: courseId,
          lesson: lessonId,
          tab,
          completed: true,
        },
        accessToken,
      ),
  });

  const markLessonCompleteMutation = useMutation({
    mutationFn: () =>
      markLessonCompleteProgress(
        {
          course: courseId,
          lesson: lessonId,
          completed: true,
        },
        accessToken,
      ),
    onError: () => {
      toastError(
        "Could not sync completion",
        "Your lesson is marked locally. It will sync when connection is stable.",
      );
    },
  });

  const remoteLesson = useMemo(
    () =>
      progressQuery.data?.lessons?.find((lesson) => lesson.lesson === lessonId),
    [lessonId, progressQuery.data],
  );

  const remoteCompletedTabs = useMemo(() => {
    return remoteLesson?.completedTabs ?? [];
  }, [remoteLesson]);

  const remoteCompletedAt = remoteLesson?.markedCompleteAt;

  useEffect(() => {
    if (remoteCompletedTabs.length === 0) {
      mergeLessonCompletion(courseId, lessonId, remoteCompletedAt);
      return;
    }

    mergeCompletedTabs(courseId, lessonId, remoteCompletedTabs);
    mergeLessonCompletion(courseId, lessonId, remoteCompletedAt);
  }, [
    courseId,
    lessonId,
    mergeCompletedTabs,
    mergeLessonCompletion,
    remoteCompletedAt,
    remoteCompletedTabs,
  ]);

  const completedSet = useMemo(() => {
    const set = new Set<string>(localCompletedTabs);

    for (const tab of remoteCompletedTabs) {
      set.add(tab);
    }

    return set;
  }, [localCompletedTabs, remoteCompletedTabs]);

  useEffect(() => {
    if (completedSet.has(activeStandardTab)) return;

    markTabCompleted(courseId, lessonId, activeStandardTab);

    if (accessToken) {
      trackProgressMutation.mutate(activeStandardTab);
    }
  }, [
    accessToken,
    activeStandardTab,
    completedSet,
    courseId,
    lessonId,
    markTabCompleted,
    trackProgressMutation,
  ]);

  const completedCount = TRACKABLE_STANDARD_TABS.filter((tab) =>
    completedSet.has(tab),
  ).length;
  const total = TRACKABLE_STANDARD_TABS.length;
  const percent = Math.round((completedCount / total) * 100);
  const lessonCompletedAt = localCompletedAt ?? remoteCompletedAt;
  const hasAttemptActivity = (remoteLesson?.totalAttempts ?? 0) > 0;
  const canMarkComplete =
    Boolean(lessonCompletedAt) || completedCount >= 2 || hasAttemptActivity;

  const markLessonComplete = () => {
    if (lessonCompletedAt || !canMarkComplete) {
      return;
    }

    const completedAt = new Date().toISOString();
    markLessonCompleted(courseId, lessonId, completedAt);
    toastSuccess("Lesson completed", "Great effort. Keep your momentum going.");

    if (accessToken) {
      markLessonCompleteMutation.mutate();
    }
  };

  return {
    percent,
    completedCount,
    total,
    isSyncing:
      progressQuery.isFetching ||
      trackProgressMutation.isPending ||
      markLessonCompleteMutation.isPending,
    lessonCompletedAt,
    canMarkComplete,
    isMarkingComplete: markLessonCompleteMutation.isPending,
    markLessonComplete,
  };
}
