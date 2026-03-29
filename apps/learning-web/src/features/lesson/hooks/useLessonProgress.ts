import { useEffect, useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { fetchMyProgress, trackLessonTabProgress } from "@repo/queries";
import type { StandardTab } from "@/stores/lessonPreferences.store";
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

  useEffect(() => {
    hydrateScope(courseId, lessonId);
  }, [courseId, hydrateScope, lessonId]);

  const progressQuery = useQuery({
    queryKey: ["lesson-progress", courseId, accessToken ?? "anonymous"],
    queryFn: () => fetchMyProgress(courseId, accessToken),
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

  const remoteCompletedTabs = useMemo(() => {
    const remoteTabs = progressQuery.data?.completedTabs ?? [];
    const tabs: string[] = [];

    for (const entry of remoteTabs) {
      if (String(entry.lesson) === lessonId) {
        tabs.push(entry.tab);
      }
    }

    return tabs;
  }, [lessonId, progressQuery.data]);

  useEffect(() => {
    if (remoteCompletedTabs.length === 0) {
      return;
    }

    mergeCompletedTabs(courseId, lessonId, remoteCompletedTabs);
  }, [courseId, lessonId, mergeCompletedTabs, remoteCompletedTabs]);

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

  return {
    percent,
    completedCount,
    total,
    isSyncing: progressQuery.isFetching || trackProgressMutation.isPending,
  };
}
