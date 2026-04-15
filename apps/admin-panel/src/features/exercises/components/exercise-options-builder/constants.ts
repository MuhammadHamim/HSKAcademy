import type { ExerciseType } from "@repo/types";

export const QUESTION_OPTIONS_TYPES = new Set<ExerciseType>([
  "listen-choose-options",
  "read-choose-options",
  "choose-right-answers",
]);

export const BANK_OPTIONS_TYPES = new Set<ExerciseType>([
  "fill-the-blanks",
  "match-sentences",
]);

export const PICTURE_CHOICE_TYPES = new Set<ExerciseType>([
  "listen-choose-picture",
  "read-choose-picture",
]);

export const PICTURE_TO_SENTENCE_TYPES = new Set<ExerciseType>([
  "picture-to-sentence",
]);

export const TRUE_FALSE_PICTURE_TYPES = new Set<ExerciseType>([
  "listen-decide-true-false-picture",
]);

export const TRUE_FALSE_SENTENCE_TYPES = new Set<ExerciseType>([
  "listen-decide-true-false-sentence",
  "read-decide-true-false-sentence",
]);

export const REARRANGE_TYPES = new Set<ExerciseType>([
  "rearrange-words",
  "rearrange-sentences",
]);
