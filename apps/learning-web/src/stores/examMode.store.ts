import { create } from "zustand";

type ExamModeState = {
  active: boolean;
  setActive: (active: boolean) => void;
};

export const useExamModeStore = create<ExamModeState>((set) => ({
  active: false,
  setActive: (active) => set({ active }),
}));
