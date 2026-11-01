import type { ExerciseType } from "@repo/types";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type ExerciseTypeVisibilityPreference = {
  showQuestion: boolean;
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type ExerciseTextSize = number;
const DEFAULT_EXERCISE_TEXT_SIZE = 26;
const MIN_EXERCISE_TEXT_SIZE = 18;
const MAX_EXERCISE_TEXT_SIZE = 64;

const DEFAULT_EXERCISE_TYPE_VISIBILITY: ExerciseTypeVisibilityPreference = {
  showQuestion: false,
  showPinyin: false,
  showEnglish: false,
  showAnswers: false,
};

type VisibilityPatch = Partial<ExerciseTypeVisibilityPreference>;

type ExerciseRendererPreferenceState = {
  visibilityByType: Partial<
    Record<ExerciseType, ExerciseTypeVisibilityPreference>
  >;
  textSize: ExerciseTextSize;
  setTypeVisibility: (type: ExerciseType, patch: VisibilityPatch) => void;
  setTextSize: (textSize: ExerciseTextSize) => void;
};

const EXERCISE_RENDERER_PREFERENCES_STORAGE_KEY =
  "hsk.lesson.exercise-renderer.preferences.v1";

const NOOP_STORAGE = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function normalizeExerciseTextSize(value: unknown): ExerciseTextSize {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.min(
      MAX_EXERCISE_TEXT_SIZE,
      Math.max(MIN_EXERCISE_TEXT_SIZE, Math.round(value)),
    );
  }

  if (value === "large") {
    return 32;
  }

  if (value === "extra-large") {
    return MAX_EXERCISE_TEXT_SIZE;
  }

  return DEFAULT_EXERCISE_TEXT_SIZE;
}

function resolveStorage() {
  if (typeof window === "undefined") {
    return NOOP_STORAGE;
  }

  return window.localStorage;
}

function mergeVisibility(
  current?: ExerciseTypeVisibilityPreference,
  fallback?: VisibilityPatch,
): ExerciseTypeVisibilityPreference {
  return {
    ...DEFAULT_EXERCISE_TYPE_VISIBILITY,
    ...(fallback ?? {}),
    ...(current ?? {}),
  };
}

function applyVisibilityPatch(
  current?: ExerciseTypeVisibilityPreference,
  patch?: VisibilityPatch,
): ExerciseTypeVisibilityPreference {
  return {
    ...DEFAULT_EXERCISE_TYPE_VISIBILITY,
    ...(current ?? {}),
    ...(patch ?? {}),
  };
}

export const useExerciseRendererPreferencesStore =
  create<ExerciseRendererPreferenceState>()(
    persist(
      (set) => ({
        visibilityByType: {},
        textSize: DEFAULT_EXERCISE_TEXT_SIZE,
        setTypeVisibility: (type, patch) => {
          set((state) => {
            const current = state.visibilityByType[type];
            return {
              visibilityByType: {
                ...state.visibilityByType,
                [type]: applyVisibilityPatch(current, patch),
              },
            };
          });
        },
        setTextSize: (textSize) => {
          set({ textSize: normalizeExerciseTextSize(textSize) });
        },
      }),
      {
        name: EXERCISE_RENDERER_PREFERENCES_STORAGE_KEY,
        storage: createJSONStorage(resolveStorage),
        partialize: (state) => ({
          visibilityByType: state.visibilityByType,
          textSize: state.textSize,
        }),
        merge: (persisted, current) => {
          const persistedState =
            persisted as Partial<ExerciseRendererPreferenceState> | undefined;

          return {
            ...current,
            ...persistedState,
            textSize: normalizeExerciseTextSize(persistedState?.textSize),
          };
        },
      },
    ),
  );

export function useExerciseTypeVisibility(
  type: ExerciseType,
  fallback?: VisibilityPatch,
) {
  const current = useExerciseRendererPreferencesStore(
    (state) => state.visibilityByType[type],
  );
  const setTypeVisibility = useExerciseRendererPreferencesStore(
    (state) => state.setTypeVisibility,
  );

  return {
    visibility: mergeVisibility(current, fallback),
    setVisibility: (patch: VisibilityPatch) => {
      setTypeVisibility(type, patch);
    },
  };
}
