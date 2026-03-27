import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type CurriculumScope = {
  courseId: string;
  lessonId: string;
  readingId: string;
};

type CurriculumScopeState = CurriculumScope & {
  setCourse: (courseId: string) => void;
  setLesson: (lessonId: string) => void;
  setReading: (readingId: string) => void;
  applyScope: (scope: Partial<CurriculumScope>) => void;
  clearScope: () => void;
};

const emptyScope: CurriculumScope = {
  courseId: "",
  lessonId: "",
  readingId: "",
};

export const useCurriculumScopeStore = create<CurriculumScopeState>()(
  persist(
    (set) => ({
      ...emptyScope,
      setCourse: (courseId) => {
        set({ courseId, lessonId: "", readingId: "" });
      },
      setLesson: (lessonId) => {
        set({ lessonId, readingId: "" });
      },
      setReading: (readingId) => {
        set({ readingId });
      },
      applyScope: (scope) => {
        set((state) => ({
          courseId: scope.courseId ?? state.courseId,
          lessonId: scope.lessonId ?? state.lessonId,
          readingId: scope.readingId ?? "",
        }));
      },
      clearScope: () => {
        set(emptyScope);
      },
    }),
    {
      name: "hsk-admin-curriculum-scope",
      storage: createJSONStorage(() => window.localStorage),
      partialize: (state) => ({
        courseId: state.courseId,
        lessonId: state.lessonId,
        readingId: state.readingId,
      }),
    },
  ),
);
