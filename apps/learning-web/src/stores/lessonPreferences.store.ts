import { create } from "zustand";

export type StandardTab =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "characters"
  | "flashcards"
  | "exercises";

type LessonState = {
  showPinyin: boolean;
  showEnglish: boolean;
  readingTextSize: number;
  activeStandardTab: StandardTab;
  setShowPinyin: (value: boolean) => void;
  setShowEnglish: (value: boolean) => void;
  setReadingTextSize: (value: number) => void;
  setActiveStandardTab: (value: StandardTab) => void;
};

export const useLessonPreferencesStore = create<LessonState>((set) => ({
  showPinyin: true,
  showEnglish: true,
  readingTextSize: 36,
  activeStandardTab: "vocabulary",
  setShowPinyin: (showPinyin) => set({ showPinyin }),
  setShowEnglish: (showEnglish) => set({ showEnglish }),
  setReadingTextSize: (readingTextSize) =>
    set({ readingTextSize: Math.min(56, Math.max(24, Math.round(readingTextSize))) }),
  setActiveStandardTab: (activeStandardTab) => set({ activeStandardTab }),
}));
