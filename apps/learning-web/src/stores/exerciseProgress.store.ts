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

export type PendingAttemptDelta = {
  exerciseId: string;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: string;
};

type PendingAttemptMap = Record<string, PendingAttemptDelta>;

type ExerciseProgressStore = {
  attemptsByScope: Record<string, AttemptMap>;
  pendingByScope: Record<string, PendingAttemptMap>;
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
  getPendingAttempts: (
    courseId: string,
    lessonId: string,
  ) => PendingAttemptDelta[];
  acknowledgePendingAttempts: (
    courseId: string,
    lessonId: string,
    syncedAttempts: PendingAttemptDelta[],
  ) => void;
  clearPendingAttempts: (courseId: string, lessonId: string) => void;
};

function getScopeKey(courseId: string, lessonId: string): string {
  return `${courseId}:${lessonId}`;
}

function getStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.exercise-attempts.${courseId}.${lessonId}`;
}

function getPendingStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.exercise-pending.${courseId}.${lessonId}`;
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

function readLocalPendingAttempts(
  courseId: string,
  lessonId: string,
): PendingAttemptMap {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(
      getPendingStorageKey(courseId, lessonId),
    );
    if (!raw) return {};

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};

    const mapped: PendingAttemptMap = {};
    for (const [exerciseId, item] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (!item || typeof item !== "object") continue;
      const pending = item as Partial<PendingAttemptDelta>;

      if (
        typeof pending.section !== "string" ||
        typeof pending.attempts !== "number" ||
        typeof pending.correctAttempts !== "number" ||
        typeof pending.lastResult !== "boolean" ||
        typeof pending.lastSubmittedAt !== "string"
      ) {
        continue;
      }

      mapped[exerciseId] = {
        exerciseId,
        section: pending.section,
        attempts: pending.attempts,
        correctAttempts: pending.correctAttempts,
        lastResult: pending.lastResult,
        lastSubmittedAt: pending.lastSubmittedAt,
      };
    }

    return mapped;
  } catch {
    return {};
  }
}

function writeLocalPendingAttempts(
  courseId: string,
  lessonId: string,
  pending: PendingAttemptMap,
): void {
  if (typeof window === "undefined") return;

  if (Object.keys(pending).length === 0) {
    window.localStorage.removeItem(getPendingStorageKey(courseId, lessonId));
    return;
  }

  window.localStorage.setItem(
    getPendingStorageKey(courseId, lessonId),
    JSON.stringify(pending),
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
    pendingByScope: {},
    hydratedScopes: {},
    hydrateScope: (courseId, lessonId) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      if (get().hydratedScopes[scopeKey]) {
        return;
      }

      const attempts = readLocalAttempts(courseId, lessonId);
      const pending = readLocalPendingAttempts(courseId, lessonId);

      set((state) => ({
        attemptsByScope: {
          ...state.attemptsByScope,
          [scopeKey]: attempts,
        },
        pendingByScope: {
          ...state.pendingByScope,
          [scopeKey]: pending,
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
      const pendingForScope = get().pendingByScope[scopeKey] ?? {};
      const current = attemptsForScope[payload.exerciseId];
      const pendingCurrent = pendingForScope[payload.exerciseId];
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

      const nextPending: PendingAttemptMap = {
        ...pendingForScope,
        [payload.exerciseId]: {
          exerciseId: payload.exerciseId,
          section: payload.section,
          attempts: (pendingCurrent?.attempts ?? 0) + 1,
          correctAttempts:
            (pendingCurrent?.correctAttempts ?? 0) + (payload.correct ? 1 : 0),
          lastResult: payload.correct,
          lastSubmittedAt: submittedAt,
        },
      };

      writeLocalAttempts(courseId, lessonId, next);
      writeLocalPendingAttempts(courseId, lessonId, nextPending);

      set((state) => ({
        attemptsByScope: {
          ...state.attemptsByScope,
          [scopeKey]: next,
        },
        pendingByScope: {
          ...state.pendingByScope,
          [scopeKey]: nextPending,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    getPendingAttempts: (courseId, lessonId) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      return Object.values(get().pendingByScope[scopeKey] ?? {});
    },
    acknowledgePendingAttempts: (courseId, lessonId, syncedAttempts) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const current = get().pendingByScope[scopeKey] ?? {};
      const next: PendingAttemptMap = { ...current };

      for (const synced of syncedAttempts) {
        const existing = next[synced.exerciseId];
        if (!existing) continue;

        const remainingAttempts = existing.attempts - synced.attempts;
        const remainingCorrect = Math.max(
          0,
          existing.correctAttempts - synced.correctAttempts,
        );

        if (remainingAttempts <= 0) {
          delete next[synced.exerciseId];
          continue;
        }

        next[synced.exerciseId] = {
          ...existing,
          attempts: remainingAttempts,
          correctAttempts: Math.min(remainingCorrect, remainingAttempts),
        };
      }

      writeLocalPendingAttempts(courseId, lessonId, next);

      set((state) => ({
        pendingByScope: {
          ...state.pendingByScope,
          [scopeKey]: next,
        },
      }));
    },
    clearPendingAttempts: (courseId, lessonId) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      writeLocalPendingAttempts(courseId, lessonId, {});

      set((state) => ({
        pendingByScope: {
          ...state.pendingByScope,
          [scopeKey]: {},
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
