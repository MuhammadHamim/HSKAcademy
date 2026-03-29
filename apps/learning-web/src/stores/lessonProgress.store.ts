import { create } from "zustand";

type CompletedTabsByScope = Record<string, string[]>;

type CompletedAtByScope = Record<string, string | undefined>;

type LessonProgressStore = {
  completedTabsByScope: CompletedTabsByScope;
  completedAtByScope: CompletedAtByScope;
  hydratedScopes: Record<string, boolean>;
  hydrateScope: (courseId: string, lessonId: string) => void;
  markTabCompleted: (courseId: string, lessonId: string, tab: string) => void;
  mergeCompletedTabs: (
    courseId: string,
    lessonId: string,
    tabs: string[],
  ) => void;
  markLessonCompleted: (
    courseId: string,
    lessonId: string,
    completedAt?: string,
  ) => void;
  mergeLessonCompletion: (
    courseId: string,
    lessonId: string,
    completedAt?: string,
  ) => void;
};

function getScopeKey(courseId: string, lessonId: string): string {
  return `${courseId}:${lessonId}`;
}

function getStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.progress.${courseId}.${lessonId}`;
}

function getCompleteStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.completed.${courseId}.${lessonId}`;
}

function uniqTabs(tabs: string[]): string[] {
  return Array.from(
    new Set(tabs.map((tab) => tab.trim()).filter((tab) => tab.length > 0)),
  );
}

function isSameTabs(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }

  return true;
}

function readLocalCompletedTabs(courseId: string, lessonId: string): string[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(getStorageKey(courseId, lessonId));
    if (!raw) return [];

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return uniqTabs(
      parsed.filter((item): item is string => typeof item === "string"),
    );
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
    getStorageKey(courseId, lessonId),
    JSON.stringify(tabs),
  );
}

function readLocalCompletedAt(
  courseId: string,
  lessonId: string,
): string | undefined {
  if (typeof window === "undefined") return undefined;

  const raw = window.localStorage.getItem(
    getCompleteStorageKey(courseId, lessonId),
  );
  if (!raw) return undefined;

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function writeLocalCompletedAt(
  courseId: string,
  lessonId: string,
  completedAt?: string,
): void {
  if (typeof window === "undefined") return;

  const key = getCompleteStorageKey(courseId, lessonId);
  if (!completedAt) {
    window.localStorage.removeItem(key);
    return;
  }

  window.localStorage.setItem(key, completedAt);
}

function chooseLaterIsoDate(
  left: string | undefined,
  right: string | undefined,
): string | undefined {
  if (!left) return right;
  if (!right) return left;

  return new Date(right).getTime() >= new Date(left).getTime() ? right : left;
}

export const useLessonProgressStore = create<LessonProgressStore>(
  (set, get) => ({
    completedTabsByScope: {},
    completedAtByScope: {},
    hydratedScopes: {},
    hydrateScope: (courseId, lessonId) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      if (get().hydratedScopes[scopeKey]) {
        return;
      }

      const completedTabs = readLocalCompletedTabs(courseId, lessonId);
      const completedAt = readLocalCompletedAt(courseId, lessonId);

      set((state) => ({
        completedTabsByScope: {
          ...state.completedTabsByScope,
          [scopeKey]: completedTabs,
        },
        completedAtByScope: {
          ...state.completedAtByScope,
          [scopeKey]: completedAt,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    markTabCompleted: (courseId, lessonId, tab) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const current = get().completedTabsByScope[scopeKey] ?? [];
      if (current.includes(tab)) {
        return;
      }

      const next = uniqTabs([...current, tab]);
      writeLocalCompletedTabs(courseId, lessonId, next);

      set((state) => ({
        completedTabsByScope: {
          ...state.completedTabsByScope,
          [scopeKey]: next,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    mergeCompletedTabs: (courseId, lessonId, tabs) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const current = get().completedTabsByScope[scopeKey] ?? [];
      const next = uniqTabs([...current, ...tabs]);
      const alreadyHydrated = get().hydratedScopes[scopeKey] ?? false;

      if (alreadyHydrated && isSameTabs(current, next)) {
        return;
      }

      writeLocalCompletedTabs(courseId, lessonId, next);

      set((state) => ({
        completedTabsByScope: {
          ...state.completedTabsByScope,
          [scopeKey]: next,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    markLessonCompleted: (courseId, lessonId, completedAt) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const nextCompletedAt = completedAt ?? new Date().toISOString();

      writeLocalCompletedAt(courseId, lessonId, nextCompletedAt);

      set((state) => ({
        completedAtByScope: {
          ...state.completedAtByScope,
          [scopeKey]: nextCompletedAt,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    mergeLessonCompletion: (courseId, lessonId, completedAt) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const current = get().completedAtByScope[scopeKey];
      const next = chooseLaterIsoDate(current, completedAt);

      if (current === next) {
        return;
      }

      writeLocalCompletedAt(courseId, lessonId, next);

      set((state) => ({
        completedAtByScope: {
          ...state.completedAtByScope,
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

export function getLessonProgressScopeKey(
  courseId: string,
  lessonId: string,
): string {
  return getScopeKey(courseId, lessonId);
}
