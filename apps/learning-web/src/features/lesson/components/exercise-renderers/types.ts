import type { IExercise } from "@repo/types";

export type ExerciseRendererProps = {
  exercise: IExercise;
  onAnswered: (
    exerciseId: string,
    correct: boolean,
    score?: {
      correctCount: number;
      answeredCount: number;
      total: number;
      answers?: Record<string, string>;
    },
  ) => void;
  questionNumberStart?: number;
};
