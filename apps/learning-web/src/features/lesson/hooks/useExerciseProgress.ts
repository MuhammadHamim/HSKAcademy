import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchFirestoreLessonProgressDetail,
  trackFirestoreExerciseAttemptBatchProgress,
} from "@/features/progress/services/firestore-progress.service";
import {
  type AttemptMap,
  type PendingAttemptDelta,
  getExerciseProgressScopeKey,
  mergeAttemptMaps,
  useExerciseProgressStore,
} from "@/stores/exerciseProgress.store";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";

type UseExerciseProgressArgs = {
  courseId: string;
  lessonId: string;
};

type RemoteLessonProgressDetail = Awaited<
  ReturnType<typeof fetchFirestoreLessonProgressDetail>
>;

const EMPTY_ATTEMPT_MAP: AttemptMap = {};
const EMPTY_PENDING_MAP: Record<string, PendingAttemptDelta> = {};

function countPendingAttempts(attempts: PendingAttemptDelta[]): number {
  return attempts.reduce((sum, item) => sum + item.attempts, 0);
}

export function useExerciseProgress({
  courseId,
  lessonId,
}: UseExerciseProgressArgs) {
  const remoteProgressRequestIdRef = useRef(0);
  const isBatchSyncingRef = useRef(false);
  const toastInfo = useLearnerToastStore((state) => state.info);
  const toastWarning = useLearnerToastStore((state) => state.warning);
  const lastSyncErrorAtRef = useRef(0);

  const authUserId = useLearnerAuthStore((state) => state.user?._id ?? "");
  const [remoteProgressDetail, setRemoteProgressDetail] =
    useState<RemoteLessonProgressDetail | null>(null);
  const [isRemoteProgressFetching, setIsRemoteProgressFetching] =
    useState(false);
  const [isBatchSyncing, setIsBatchSyncing] = useState(false);
  const scopeKey = useMemo(
    () => getExerciseProgressScopeKey(courseId, lessonId),
    [courseId, lessonId],
  );
  const attemptMap = useExerciseProgressStore(
    (state) => state.attemptsByScope[scopeKey] ?? EMPTY_ATTEMPT_MAP,
  );
  const hydrateScope = useExerciseProgressStore((state) => state.hydrateScope);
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

  const refreshRemoteProgressDetail = useCallback(async () => {
    if (!authUserId) {
      setRemoteProgressDetail(null);
      setIsRemoteProgressFetching(false);
      return;
    }

    const requestId = remoteProgressRequestIdRef.current + 1;
    remoteProgressRequestIdRef.current = requestId;
    setIsRemoteProgressFetching(true);

    try {
      const detail = await fetchFirestoreLessonProgressDetail(
        courseId,
        lessonId,
        authUserId,
      );

      if (remoteProgressRequestIdRef.current === requestId) {
        setRemoteProgressDetail(detail);
      }
    } catch {
      // Preserve local progress and retry on scheduled sync.
    } finally {
      if (remoteProgressRequestIdRef.current === requestId) {
        setIsRemoteProgressFetching(false);
      }
    }
  }, [authUserId, courseId, lessonId]);

  useEffect(() => {
    void refreshRemoteProgressDetail();

    return () => {
      remoteProgressRequestIdRef.current += 1;
    };
  }, [refreshRemoteProgressDetail]);

  useEffect(() => {
    isBatchSyncingRef.current = isBatchSyncing;
  }, [isBatchSyncing]);

  const flushPendingAttempts = useCallback(async () => {
    if (!authUserId || isBatchSyncingRef.current) {
      return;
    }

    const pendingAttempts = useExerciseProgressStore
      .getState()
      .getPendingAttempts(courseId, lessonId);

    if (pendingAttempts.length === 0) {
      return;
    }

    setIsBatchSyncing(true);
    isBatchSyncingRef.current = true;

    try {
      await trackFirestoreExerciseAttemptBatchProgress(
        {
          course: courseId,
          lesson: lessonId,
          attempts: pendingAttempts.map((attempt) => ({
            exercise: attempt.exerciseId,
            section: attempt.section,
            attempts: attempt.attempts,
            correctAttempts: attempt.correctAttempts,
            lastResult: attempt.lastResult,
            lastSubmittedAt: attempt.lastSubmittedAt,
          })),
        },
        authUserId,
      );

      acknowledgePendingAttempts(courseId, lessonId, pendingAttempts);
      void refreshRemoteProgressDetail();

      const syncedAttempts = countPendingAttempts(pendingAttempts);
      if (syncedAttempts >= 4) {
        toastInfo("Progress synced", `${syncedAttempts} updates saved.`);
      }
    } catch {
      const now = Date.now();
      if (now - lastSyncErrorAtRef.current > 15_000) {
        toastWarning(
          "Sync delayed",
          "Your progress is safe locally and will retry automatically.",
        );
        lastSyncErrorAtRef.current = now;
      }
    } finally {
      setIsBatchSyncing(false);
      isBatchSyncingRef.current = false;
    }
  }, [
    acknowledgePendingAttempts,
    authUserId,
    courseId,
    lessonId,
    refreshRemoteProgressDetail,
    toastInfo,
    toastWarning,
  ]);

  const remoteAttemptMap = useMemo<AttemptMap>(() => {
    const data = remoteProgressDetail;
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
  }, [remoteProgressDetail]);

  const mergedAttemptMap = useMemo(
    () => mergeAttemptMaps(attemptMap, remoteAttemptMap),
    [attemptMap, remoteAttemptMap],
  );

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

    if (!authUserId) {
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
    if (!authUserId) {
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
  }, [authUserId, flushPendingAttempts]);

  return {
    attemptsByExercise: mergedAttemptMap,
    recordAttempt,
    isSyncing: isRemoteProgressFetching || isBatchSyncing,
    pendingAttemptCount,
  };
}
