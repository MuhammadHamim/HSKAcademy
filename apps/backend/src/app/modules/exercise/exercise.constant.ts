import type { ExerciseType } from "@repo/types";

export const EXERCISE_ORDER_CHOICES = ["A", "B", "C", "D", "E", "F"] as const;

export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  "listen-choose-picture": "Listen -> Choose picture",
  "listen-decide-true-false-picture": "Listen -> True/False (picture)",
  "listen-decide-true-false-sentence": "Listen -> True/False (sentence)",
  "listen-choose-options": "Listen -> Choose options",
  "read-choose-picture": "Read -> Choose picture",
  "read-decide-true-false-sentence": "Read -> True/False (sentence)",
  "read-choose-options": "Read -> Choose options",
  "fill-the-blanks": "Fill the blanks",
  "match-sentences": "Match sentences",
  "rearrange-words": "Rearrange words",
  "choose-right-answers": "Choose right answers",
};

export const EXERCISE_AUDIO_REQUIRED: ExerciseType[] = [
  "listen-choose-picture",
  "listen-decide-true-false-picture",
  "listen-decide-true-false-sentence",
  "listen-choose-options",
];
