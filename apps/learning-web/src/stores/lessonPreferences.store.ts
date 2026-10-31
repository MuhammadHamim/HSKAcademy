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
  toneColors: boolean;
  showEnglish: boolean;
  readingTextSize: number;
  activeStandardTab: StandardTab;
  setShowPinyin: (value: boolean) => void;
  setToneColors: (value: boolean) => void;
  setShowEnglish: (value: boolean) => void;
  setReadingTextSize: (value: number) => void;
  setActiveStandardTab: (value: StandardTab) => void;
};

export const useLessonPreferencesStore = create<LessonState>((set) => ({
  showPinyin: true,
  toneColors: true,
  showEnglish: true,
  readingTextSize: 36,
  activeStandardTab: "vocabulary",
  setShowPinyin: (showPinyin) => set({ showPinyin }),
  setToneColors: (toneColors) => set({ toneColors }),
  setShowEnglish: (showEnglish) => set({ showEnglish }),
  setReadingTextSize: (readingTextSize) =>
    set({ readingTextSize: Math.min(56, Math.max(24, Math.round(readingTextSize))) }),
  setActiveStandardTab: (activeStandardTab) => set({ activeStandardTab }),
}));
