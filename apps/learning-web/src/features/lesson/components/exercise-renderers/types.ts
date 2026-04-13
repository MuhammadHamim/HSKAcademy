import type { IExercise } from "@repo/types";

export type ExerciseRendererProps = {
  exercise: IExercise;
  onAnswered: (exerciseId: string, correct: boolean) => void;
  questionNumberStart?: number;
};
