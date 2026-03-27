import { create } from "zustand";

export type StandardTab =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "characters"
  | "culture"
  | "flashcards"
  | "exercises";

type LessonState = {
  showPinyin: boolean;
  showEnglish: boolean;
  activeStandardTab: StandardTab;
  setShowPinyin: (value: boolean) => void;
  setShowEnglish: (value: boolean) => void;
  setActiveStandardTab: (value: StandardTab) => void;
};

export const useLessonPreferencesStore = create<LessonState>((set) => ({
  showPinyin: true,
  showEnglish: true,
  activeStandardTab: "vocabulary",
  setShowPinyin: (showPinyin) => set({ showPinyin }),
  setShowEnglish: (showEnglish) => set({ showEnglish }),
  setActiveStandardTab: (activeStandardTab) => set({ activeStandardTab }),
}));
