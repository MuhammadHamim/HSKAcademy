import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { fetchMyProgress, trackLessonTabProgress } from "@repo/queries";
import type {
  LessonScope,
  StandardTab,
} from "@/stores/lessonPreferences.store";

const TRACKABLE_STANDARD_TABS: StandardTab[] = [
  "vocabulary",
  "reading",
  "grammar",
  "characters",
  "culture",
  "flashcards",
  "exercises",
];

const ACCESS_TOKEN_KEYS = [
  "hsk_learner_access_token",
  "hsk_access_token",
  "accessToken",
];

function getAccessTokenFromStorage(): string | undefined {
  if (typeof window === "undefined") return undefined;

  for (const key of ACCESS_TOKEN_KEYS) {
    const value = window.localStorage.getItem(key);
    if (value && value.trim()) return value;
  }

  return undefined;
}

function getLocalKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.progress.${courseId}.${lessonId}`;
}

function readLocalCompletedTabs(courseId: string, lessonId: string): string[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(getLocalKey(courseId, lessonId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

function writeLocalCompletedTabs(
  courseId: string,
  lessonId: string,
  tabs: string[],
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    getLocalKey(courseId, lessonId),
    JSON.stringify(tabs),
  );
}

type UseLessonProgressArgs = {
  courseId: string;
  lessonId: string;
  activeScope: LessonScope;
  activeStandardTab: StandardTab;
};

export function useLessonProgress({
  courseId,
  lessonId,
  activeScope,
  activeStandardTab,
}: UseLessonProgressArgs) {
  const accessToken = getAccessTokenFromStorage();
  const [localCompletedTabs, setLocalCompletedTabs] = useState<string[]>([]);

  useEffect(() => {
    setLocalCompletedTabs(readLocalCompletedTabs(courseId, lessonId));
  }, [courseId, lessonId]);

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

  const completedSet = useMemo(() => {
    const set = new Set<string>(localCompletedTabs);

    const remoteTabs = progressQuery.data?.completedTabs ?? [];
    for (const entry of remoteTabs) {
      if (String(entry.lesson) === lessonId) {
        set.add(entry.tab);
      }
    }

    return set;
  }, [lessonId, localCompletedTabs, progressQuery.data]);

  useEffect(() => {
    if (activeScope !== "standard") return;
    if (completedSet.has(activeStandardTab)) return;

    setLocalCompletedTabs((prev) => {
      if (prev.includes(activeStandardTab)) return prev;
      const next = [...prev, activeStandardTab];
      writeLocalCompletedTabs(courseId, lessonId, next);
      return next;
    });

    if (accessToken) {
      trackProgressMutation.mutate(activeStandardTab);
    }
  }, [
    accessToken,
    activeScope,
    activeStandardTab,
    completedSet,
    courseId,
    lessonId,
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
