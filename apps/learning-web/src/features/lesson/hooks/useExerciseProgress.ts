import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { fetchMyProgress, trackExerciseAttemptProgress } from "@repo/queries";

type AttemptStats = {
  exerciseId: string;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: string;
};

type AttemptMap = Record<string, AttemptStats>;

type UseExerciseProgressArgs = {
  courseId: string;
  lessonId: string;
};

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

function getStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.exercise-attempts.${courseId}.${lessonId}`;
}

function readLocalAttempts(courseId: string, lessonId: string): AttemptMap {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(getStorageKey(courseId, lessonId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;

    if (!parsed || typeof parsed !== "object") return {};

    const entries = Object.entries(parsed as Record<string, unknown>);
    const mapped: AttemptMap = {};

    for (const [exerciseId, item] of entries) {
      if (!item || typeof item !== "object") continue;
      const attempt = item as Partial<AttemptStats>;

      if (
        typeof attempt.section !== "string" ||
        typeof attempt.attempts !== "number" ||
        typeof attempt.correctAttempts !== "number" ||
        typeof attempt.lastResult !== "boolean" ||
        typeof attempt.lastSubmittedAt !== "string"
      ) {
        continue;
      }

      mapped[exerciseId] = {
        exerciseId,
        section: attempt.section,
        attempts: attempt.attempts,
        correctAttempts: attempt.correctAttempts,
        lastResult: attempt.lastResult,
        lastSubmittedAt: attempt.lastSubmittedAt,
      };
    }

    return mapped;
  } catch {
    return {};
  }
}

function writeLocalAttempts(
  courseId: string,
  lessonId: string,
  attempts: AttemptMap,
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    getStorageKey(courseId, lessonId),
    JSON.stringify(attempts),
  );
}

function mergeAttemptMaps(base: AttemptMap, incoming: AttemptMap): AttemptMap {
  const merged: AttemptMap = { ...base };

  for (const [exerciseId, attempt] of Object.entries(incoming)) {
    const current = merged[exerciseId];

    if (!current) {
      merged[exerciseId] = attempt;
      continue;
    }

    const currentDate = new Date(current.lastSubmittedAt).getTime() || 0;
    const incomingDate = new Date(attempt.lastSubmittedAt).getTime() || 0;

    if (incomingDate >= currentDate) {
      merged[exerciseId] = {
        ...attempt,
        attempts: Math.max(current.attempts, attempt.attempts),
        correctAttempts: Math.max(
          current.correctAttempts,
          attempt.correctAttempts,
        ),
      };
    }
  }

  return merged;
}

export function useExerciseProgress({
  courseId,
  lessonId,
}: UseExerciseProgressArgs) {
  const accessToken = getAccessTokenFromStorage();
  const [attemptMap, setAttemptMap] = useState<AttemptMap>({});

  useEffect(() => {
    setAttemptMap(readLocalAttempts(courseId, lessonId));
  }, [courseId, lessonId]);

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

    setAttemptMap((prev) => {
      const merged = mergeAttemptMaps(prev, remoteAttemptMap);
      writeLocalAttempts(courseId, lessonId, merged);
      return merged;
    });
  }, [courseId, lessonId, remoteAttemptMap]);

  const recordAttempt = (
    exerciseId: string,
    section: string,
    correct: boolean,
  ) => {
    const nowIso = new Date().toISOString();

    setAttemptMap((prev) => {
      const current = prev[exerciseId];
      const next: AttemptMap = {
        ...prev,
        [exerciseId]: {
          exerciseId,
          section,
          attempts: (current?.attempts ?? 0) + 1,
          correctAttempts: (current?.correctAttempts ?? 0) + (correct ? 1 : 0),
          lastResult: correct,
          lastSubmittedAt: nowIso,
        },
      };

      writeLocalAttempts(courseId, lessonId, next);
      return next;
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
