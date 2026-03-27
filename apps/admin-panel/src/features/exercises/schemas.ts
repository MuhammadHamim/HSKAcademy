import { z } from "zod";
import type { ExerciseType } from "@repo/types";
import { EXERCISE_TYPES } from "@repo/types";
import { getExercisePayloadTemplate } from "@/features/content/shared/helpers";

export const exerciseItemSchema = z.object({
  type: z.enum(EXERCISE_TYPES),
  section: z.string().min(1),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  order: z.coerce.number().int().min(0),
  audioUrl: z.string().default(""),
  payloadJson: z.string().min(2),
});

export const createExercisesSchema = z.object({
  items: z.array(exerciseItemSchema).min(1),
});

export const importExercisesSchema = z.object({
  dryRun: z.boolean().default(false),
  payloadText: z.string().min(2),
  payloadFile: z
    .custom<File | null>((value) => value === null || value instanceof File, {
      message: "Invalid file",
    })
    .nullable(),
});

export type CreateExercisesValues = z.infer<typeof createExercisesSchema>;
export type ImportExercisesValues = z.infer<typeof importExercisesSchema>;

export const defaultExerciseType: ExerciseType = "listen-choose-options";

export const LISTEN_EXERCISE_TYPES: readonly ExerciseType[] = [
  "listen-choose-picture",
  "listen-decide-true-false-picture",
  "listen-decide-true-false-sentence",
  "listen-choose-options",
];

export const EXERCISE_REQUIRED_PAYLOAD_KEYS: Record<
  ExerciseType,
  readonly string[]
> = {
  "listen-choose-picture": ["audio", "pictures", "questions"],
  "listen-decide-true-false-picture": ["audio", "questions"],
  "listen-decide-true-false-sentence": ["audio", "questions"],
  "listen-choose-options": ["audio", "questions"],
  "read-choose-picture": ["pictures", "questions"],
  "read-decide-true-false-sentence": ["questions"],
  "read-choose-options": ["questions"],
  "fill-the-blanks": ["options", "questions"],
  "match-sentences": ["options", "questions"],
  "rearrange-words": ["questions"],
  "choose-right-answers": ["questions"],
};

export const EXERCISE_TYPE_HELP_TEXT: Record<ExerciseType, string> = {
  "listen-choose-picture":
    "Requires audio, pictures (2-6), and questions with answer A-F.",
  "listen-decide-true-false-picture":
    "Requires audio and questions with picture URL + boolean answer.",
  "listen-decide-true-false-sentence":
    "Requires audio and sentence questions with boolean answer.",
  "listen-choose-options":
    "Requires audio and questions with 2-3 options and answer A-C.",
  "read-choose-picture":
    "Requires pictures (2-6) and questions with answer A-F.",
  "read-decide-true-false-sentence":
    "Requires sentence questions with boolean answer.",
  "read-choose-options": "Requires questions with 2-3 options and answer A-C.",
  "fill-the-blanks":
    "Requires options bank and questions where answer matches an option zh value.",
  "match-sentences":
    "Requires options with order A-F and questions with answer A-F.",
  "rearrange-words":
    "Requires questions where each question includes ordered words array.",
  "choose-right-answers":
    "Requires passage fields and questions with 2-3 options and answer A-C.",
};

export function requiresExerciseAudio(type: ExerciseType) {
  return LISTEN_EXERCISE_TYPES.includes(type);
}

export const emptyExerciseItem: CreateExercisesValues["items"][number] = {
  type: defaultExerciseType,
  section: "Section A",
  titleZh: "",
  titleEn: "",
  order: 1,
  audioUrl: "",
  payloadJson: getExercisePayloadTemplate(defaultExerciseType),
};
