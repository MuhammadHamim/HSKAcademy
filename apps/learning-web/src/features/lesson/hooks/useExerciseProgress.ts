import { useEffect, useMemo } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { fetchMyProgress, trackExerciseAttemptProgress } from "@repo/queries";
import {
  type AttemptMap,
  getExerciseProgressScopeKey,
  mergeAttemptMaps,
  useExerciseProgressStore,
} from "@/stores/exerciseProgress.store";

type UseExerciseProgressArgs = {
  courseId: string;
  lessonId: string;
};

const ACCESS_TOKEN_KEYS = [
  "hsk_learner_access_token",
  "hsk_access_token",
  "accessToken",
];

const EMPTY_ATTEMPT_MAP: AttemptMap = {};

function getAccessTokenFromStorage(): string | undefined {
  if (typeof window === "undefined") return undefined;

  for (const key of ACCESS_TOKEN_KEYS) {
    const value = window.localStorage.getItem(key);
    if (value && value.trim()) return value;
  }

  return undefined;
}

export function useExerciseProgress({
  courseId,
  lessonId,
}: UseExerciseProgressArgs) {
  const accessToken = getAccessTokenFromStorage();
  const scopeKey = useMemo(
    () => getExerciseProgressScopeKey(courseId, lessonId),
    [courseId, lessonId],
  );
  const attemptMap = useExerciseProgressStore(
    (state) => state.attemptsByScope[scopeKey] ?? EMPTY_ATTEMPT_MAP,
  );
  const hydrateScope = useExerciseProgressStore((state) => state.hydrateScope);
  const mergeRemoteAttempts = useExerciseProgressStore(
    (state) => state.mergeRemoteAttempts,
  );
  const recordLocalAttempt = useExerciseProgressStore(
    (state) => state.recordAttempt,
  );

  useEffect(() => {
    hydrateScope(courseId, lessonId);
  }, [courseId, hydrateScope, lessonId]);

  const progressQuery = useQuery({
    queryKey: [
      "exercise-progress",
      courseId,
      lessonId,
      accessToken ?? "anonymous",
    ],
    queryFn: () => fetchMyProgress(courseId, accessToken),
    enabled: Boolean(accessToken),
    staleTime: 30_000,
  });

  const trackMutation = useMutation({
    mutationFn: (payload: {
      exerciseId: string;
      section: string;
      correct: boolean;
    }) =>
      trackExerciseAttemptProgress(
        {
          course: courseId,
          lesson: lessonId,
          exercise: payload.exerciseId,
          section: payload.section,
          correct: payload.correct,
        },
        accessToken,
      ),
  });

  const remoteAttemptMap = useMemo<AttemptMap>(() => {
    const data = progressQuery.data;
    if (!data) return {};

    const mapped: AttemptMap = {};

    for (const attempt of data.exerciseAttempts ?? []) {
      if (String(attempt.lesson) !== lessonId) continue;
      mapped[String(attempt.exercise)] = {
        exerciseId: String(attempt.exercise),
        section: attempt.section,
        attempts: attempt.attempts,
        correctAttempts: attempt.correctAttempts,
        lastResult: attempt.lastResult,
        lastSubmittedAt: attempt.lastSubmittedAt,
      };
    }

    return mapped;
  }, [lessonId, progressQuery.data]);

  const mergedAttemptMap = useMemo(
    () => mergeAttemptMaps(attemptMap, remoteAttemptMap),
    [attemptMap, remoteAttemptMap],
  );

  useEffect(() => {
    if (!Object.keys(remoteAttemptMap).length) return;

    mergeRemoteAttempts(courseId, lessonId, remoteAttemptMap);
  }, [courseId, lessonId, mergeRemoteAttempts, remoteAttemptMap]);

  const recordAttempt = (
    exerciseId: string,
    section: string,
    correct: boolean,
  ) => {
    recordLocalAttempt(courseId, lessonId, {
      exerciseId,
      section,
      correct,
    });

    if (accessToken) {
      trackMutation.mutate({ exerciseId, section, correct });
    }
  };

  return {
    attemptsByExercise: mergedAttemptMap,
    recordAttempt,
    isSyncing: progressQuery.isFetching || trackMutation.isPending,
  };
}
