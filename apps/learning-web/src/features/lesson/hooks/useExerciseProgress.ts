import { useCallback, useEffect, useMemo, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  fetchLessonProgressDetail,
  trackExerciseAttemptBatchProgress,
} from "@repo/queries";
import {
  type AttemptMap,
  type PendingAttemptDelta,
  getExerciseProgressScopeKey,
  mergeAttemptMaps,
  useExerciseProgressStore,
} from "@/stores/exerciseProgress.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";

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
const EMPTY_PENDING_MAP: Record<string, PendingAttemptDelta> = {};

function countPendingAttempts(attempts: PendingAttemptDelta[]): number {
  return attempts.reduce((sum, item) => sum + item.attempts, 0);
}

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
  const toastInfo = useLearnerToastStore((state) => state.info);
  const toastWarning = useLearnerToastStore((state) => state.warning);
  const lastSyncErrorAtRef = useRef(0);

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
  const pendingByExercise = useExerciseProgressStore(
    (state) => state.pendingByScope[scopeKey] ?? EMPTY_PENDING_MAP,
  );
  const acknowledgePendingAttempts = useExerciseProgressStore(
    (state) => state.acknowledgePendingAttempts,
  );

  const pendingAttemptCount = useMemo(
    () => countPendingAttempts(Object.values(pendingByExercise)),
    [pendingByExercise],
  );

  useEffect(() => {
    hydrateScope(courseId, lessonId);
  }, [courseId, hydrateScope, lessonId]);

  const progressQuery = useQuery({
    queryKey: [
      "exercise-progress-detail",
      courseId,
      lessonId,
      accessToken ?? "anonymous",
    ],
    queryFn: () => fetchLessonProgressDetail(courseId, lessonId, accessToken),
    enabled: Boolean(accessToken),
    staleTime: 30_000,
  });

  const trackBatchMutation = useMutation({
    mutationFn: (attempts: PendingAttemptDelta[]) =>
      trackExerciseAttemptBatchProgress(
        {
          course: courseId,
          lesson: lessonId,
          attempts: attempts.map((attempt) => ({
            exercise: attempt.exerciseId,
            section: attempt.section,
            attempts: attempt.attempts,
            correctAttempts: attempt.correctAttempts,
            lastResult: attempt.lastResult,
            lastSubmittedAt: attempt.lastSubmittedAt,
          })),
        },
        accessToken,
      ),
    onSuccess: (_progress, attempts) => {
      acknowledgePendingAttempts(courseId, lessonId, attempts);
      void progressQuery.refetch();

      const syncedAttempts = countPendingAttempts(attempts);
      if (syncedAttempts >= 4) {
        toastInfo("Progress synced", `${syncedAttempts} updates saved.`);
      }
    },
    onError: () => {
      const now = Date.now();
      if (now - lastSyncErrorAtRef.current > 15_000) {
        toastWarning(
          "Sync delayed",
          "Your progress is safe locally and will retry automatically.",
        );
        lastSyncErrorAtRef.current = now;
      }
    },
  });

  const flushPendingAttempts = useCallback(async () => {
    if (!accessToken || trackBatchMutation.isPending) {
      return;
    }

    const pendingAttempts = useExerciseProgressStore
      .getState()
      .getPendingAttempts(courseId, lessonId);

    if (pendingAttempts.length === 0) {
      return;
    }

    try {
      await trackBatchMutation.mutateAsync(pendingAttempts);
    } catch {
      // Keep pending attempts in local store for next automatic retry.
    }
  }, [accessToken, courseId, lessonId, trackBatchMutation]);

  const remoteAttemptMap = useMemo<AttemptMap>(() => {
    const data = progressQuery.data;
    if (!data) return {};

    const mapped: AttemptMap = {};

    for (const attempt of data.exercises ?? []) {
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
  }, [progressQuery.data]);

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

    if (!accessToken) {
      return;
    }

    const nextPendingAttempts = countPendingAttempts(
      useExerciseProgressStore
        .getState()
        .getPendingAttempts(courseId, lessonId),
    );

    if (nextPendingAttempts >= 3) {
      void flushPendingAttempts();
    }
  };

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void flushPendingAttempts();
    }, 10_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void flushPendingAttempts();
      }
    };

    const handleBeforeUnload = () => {
      void flushPendingAttempts();
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      void flushPendingAttempts();
    };
  }, [accessToken, flushPendingAttempts]);

  return {
    attemptsByExercise: mergedAttemptMap,
    recordAttempt,
    isSyncing: progressQuery.isFetching || trackBatchMutation.isPending,
    pendingAttemptCount,
  };
}
