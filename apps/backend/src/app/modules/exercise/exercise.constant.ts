export const EXERCISE_TYPES = [
  "listen-choose-picture",
  "listen-decide-true-false-picture",
  "listen-decide-true-false-sentence",
  "listen-choose-options",
  "read-choose-picture",
  "read-decide-true-false-sentence",
  "read-choose-options",
  "fill-the-blanks",
  "match-sentences",
  "rearrange-words",
  "rearrange-sentences",
  "picture-to-sentence",
  "choose-right-answers",
] as const;

export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export const EXERCISE_SECTIONS = ["Listening", "Reading", "Writing"] as const;

export type ExerciseSection = (typeof EXERCISE_SECTIONS)[number];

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
  "rearrange-sentences": "Rearrange sentences",
  "picture-to-sentence": "Picture to sentence",
  "choose-right-answers": "Choose right answers",
};

export const EXERCISE_AUDIO_REQUIRED: ExerciseType[] = [
  // Listening now supports lesson-level shared audio instead of per-exercise required audio.
];
