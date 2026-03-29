import { create } from "zustand";

type CompletedTabsByScope = Record<string, string[]>;

type LessonProgressStore = {
  completedTabsByScope: CompletedTabsByScope;
  hydratedScopes: Record<string, boolean>;
  hydrateScope: (courseId: string, lessonId: string) => void;
  markTabCompleted: (courseId: string, lessonId: string, tab: string) => void;
  mergeCompletedTabs: (
    courseId: string,
    lessonId: string,
    tabs: string[],
  ) => void;
};

function getScopeKey(courseId: string, lessonId: string): string {
  return `${courseId}:${lessonId}`;
}

function getStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.progress.${courseId}.${lessonId}`;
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

export const useLessonProgressStore = create<LessonProgressStore>(
  (set, get) => ({
    completedTabsByScope: {},
    hydratedScopes: {},
    hydrateScope: (courseId, lessonId) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      if (get().hydratedScopes[scopeKey]) {
        return;
      }

      const completedTabs = readLocalCompletedTabs(courseId, lessonId);

      set((state) => ({
        completedTabsByScope: {
          ...state.completedTabsByScope,
          [scopeKey]: completedTabs,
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
  }),
);

export function getLessonProgressScopeKey(
  courseId: string,
  lessonId: string,
): string {
  return getScopeKey(courseId, lessonId);
}
