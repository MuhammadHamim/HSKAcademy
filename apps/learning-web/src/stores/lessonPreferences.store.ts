import { create } from "zustand";

export type LessonScope = "standard" | "workbook";

export type StandardTab =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "characters"
  | "culture"
  | "flashcards"
  | "exercises";

export type WorkbookTab = "listening" | "reading" | "writing";

export type UiLanguage = "en" | "zh";

type LessonState = {
  showPinyin: boolean;
  showEnglish: boolean;
  uiLanguage: UiLanguage;
  activeScope: LessonScope;
  activeStandardTab: StandardTab;
  activeWorkbookTab: WorkbookTab;
  setShowPinyin: (value: boolean) => void;
  setShowEnglish: (value: boolean) => void;
  setUiLanguage: (value: UiLanguage) => void;
  setActiveScope: (value: LessonScope) => void;
  setActiveStandardTab: (value: StandardTab) => void;
  setActiveWorkbookTab: (value: WorkbookTab) => void;
};

export const useLessonPreferencesStore = create<LessonState>((set) => ({
  showPinyin: true,
  showEnglish: true,
  uiLanguage: "en",
  activeScope: "standard",
  activeStandardTab: "vocabulary",
  activeWorkbookTab: "listening",
  setShowPinyin: (showPinyin) => set({ showPinyin }),
  setShowEnglish: (showEnglish) => set({ showEnglish }),
  setUiLanguage: (uiLanguage) => set({ uiLanguage }),
  setActiveScope: (activeScope) => set({ activeScope }),
  setActiveStandardTab: (activeStandardTab) => set({ activeStandardTab }),
  setActiveWorkbookTab: (activeWorkbookTab) => set({ activeWorkbookTab }),
}));
