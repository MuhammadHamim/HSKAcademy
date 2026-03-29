import { create } from "zustand";

export type AttemptStats = {
  exerciseId: string;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: string;
};

export type AttemptMap = Record<string, AttemptStats>;

type ExerciseProgressStore = {
  attemptsByScope: Record<string, AttemptMap>;
  hydratedScopes: Record<string, boolean>;
  hydrateScope: (courseId: string, lessonId: string) => void;
  mergeRemoteAttempts: (
    courseId: string,
    lessonId: string,
    incoming: AttemptMap,
  ) => void;
  recordAttempt: (
    courseId: string,
    lessonId: string,
    payload: {
      exerciseId: string;
      section: string;
      correct: boolean;
      submittedAt?: string;
    },
  ) => void;
};

function getScopeKey(courseId: string, lessonId: string): string {
  return `${courseId}:${lessonId}`;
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

function isAttemptStatsEqual(left: AttemptStats, right: AttemptStats): boolean {
  return (
    left.exerciseId === right.exerciseId &&
    left.section === right.section &&
    left.attempts === right.attempts &&
    left.correctAttempts === right.correctAttempts &&
    left.lastResult === right.lastResult &&
    left.lastSubmittedAt === right.lastSubmittedAt
  );
}

function isAttemptMapEqual(left: AttemptMap, right: AttemptMap): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);

  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  for (const key of leftKeys) {
    const leftAttempt = left[key];
    const rightAttempt = right[key];
    if (!leftAttempt || !rightAttempt) {
      return false;
    }

    if (!isAttemptStatsEqual(leftAttempt, rightAttempt)) {
      return false;
    }
  }

  return true;
}

export function mergeAttemptMaps(
  base: AttemptMap,
  incoming: AttemptMap,
): AttemptMap {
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

export const useExerciseProgressStore = create<ExerciseProgressStore>(
  (set, get) => ({
    attemptsByScope: {},
    hydratedScopes: {},
    hydrateScope: (courseId, lessonId) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      if (get().hydratedScopes[scopeKey]) {
        return;
      }

      const attempts = readLocalAttempts(courseId, lessonId);

      set((state) => ({
        attemptsByScope: {
          ...state.attemptsByScope,
          [scopeKey]: attempts,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    mergeRemoteAttempts: (courseId, lessonId, incoming) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const current = get().attemptsByScope[scopeKey] ?? {};
      const merged = mergeAttemptMaps(current, incoming);
      const alreadyHydrated = get().hydratedScopes[scopeKey] ?? false;

      if (alreadyHydrated && isAttemptMapEqual(current, merged)) {
        return;
      }

      writeLocalAttempts(courseId, lessonId, merged);

      set((state) => ({
        attemptsByScope: {
          ...state.attemptsByScope,
          [scopeKey]: merged,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    recordAttempt: (courseId, lessonId, payload) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const attemptsForScope = get().attemptsByScope[scopeKey] ?? {};
      const current = attemptsForScope[payload.exerciseId];
      const submittedAt = payload.submittedAt ?? new Date().toISOString();

      const next: AttemptMap = {
        ...attemptsForScope,
        [payload.exerciseId]: {
          exerciseId: payload.exerciseId,
          section: payload.section,
          attempts: (current?.attempts ?? 0) + 1,
          correctAttempts:
            (current?.correctAttempts ?? 0) + (payload.correct ? 1 : 0),
          lastResult: payload.correct,
          lastSubmittedAt: submittedAt,
        },
      };

      writeLocalAttempts(courseId, lessonId, next);

      set((state) => ({
        attemptsByScope: {
          ...state.attemptsByScope,
          [scopeKey]: next,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
  }),
);

export function getExerciseProgressScopeKey(
  courseId: string,
  lessonId: string,
): string {
  return getScopeKey(courseId, lessonId);
}
