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
        set((state) => {
          const nextCourseId = scope.courseId ?? state.courseId;
          const hasCourseUpdate = scope.courseId !== undefined;
          const hasLessonUpdate = scope.lessonId !== undefined;

          const nextLessonId = hasLessonUpdate
            ? (scope.lessonId ?? "")
            : hasCourseUpdate && scope.courseId !== state.courseId
              ? ""
              : state.lessonId;

          const shouldResetReading =
            (hasCourseUpdate && scope.courseId !== state.courseId) ||
            (hasLessonUpdate && nextLessonId !== state.lessonId);

          const nextReadingId =
            scope.readingId !== undefined
              ? scope.readingId
              : shouldResetReading
                ? ""
                : state.readingId;

          return {
            courseId: nextCourseId,
            lessonId: nextLessonId,
            readingId: nextReadingId,
          };
        });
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
