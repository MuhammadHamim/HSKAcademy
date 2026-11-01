import { z } from "zod";
import type { ExerciseSection, ExerciseType } from "@repo/types";
import {
  EXERCISE_SECTIONS as SHARED_EXERCISE_SECTIONS,
  EXERCISE_TYPES,
} from "@repo/types";
import { getExercisePayloadTemplate } from "@/features/content/shared/helpers";

export const EXERCISE_SECTIONS = SHARED_EXERCISE_SECTIONS;

export const exerciseItemSchema = z.object({
  type: z.enum(EXERCISE_TYPES),
  section: z.enum(EXERCISE_SECTIONS),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  order: z.coerce.number().int().min(1),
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

export const EXERCISE_SECTION_BY_TYPE: Record<ExerciseType, ExerciseSection> = {
  "listen-choose-picture": "Listening",
  "listen-decide-true-false-picture": "Listening",
  "listen-decide-true-false-sentence": "Listening",
  "listen-choose-options": "Listening",
  "read-choose-picture": "Reading",
  "read-decide-true-false-sentence": "Reading",
  "read-choose-options": "Reading",
  "fill-the-blanks": "Writing",
  "match-sentences": "Writing",
  "rearrange-words": "Writing",
  "rearrange-sentences": "Writing",
  "picture-to-sentence": "Writing",
  "choose-right-answers": "Reading",
};

export function getDefaultExerciseSection(type: ExerciseType): ExerciseSection {
  return EXERCISE_SECTION_BY_TYPE[type];
}

export function normalizeExerciseSection(
  value: unknown,
  type: ExerciseType,
): ExerciseSection {
  return EXERCISE_SECTIONS.includes(value as ExerciseSection)
    ? (value as ExerciseSection)
    : getDefaultExerciseSection(type);
}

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
  "listen-choose-picture": ["pictures", "questions"],
  "listen-decide-true-false-picture": ["questions"],
  "listen-decide-true-false-sentence": ["questions"],
  "listen-choose-options": ["questions"],
  "read-choose-picture": ["pictures", "questions"],
  "read-decide-true-false-sentence": ["questions"],
  "read-choose-options": ["questions"],
  "fill-the-blanks": ["options", "questions"],
  "match-sentences": ["options", "questions"],
  "rearrange-words": ["questions"],
  "rearrange-sentences": ["questions"],
  "picture-to-sentence": ["questions"],
  "choose-right-answers": ["questions"],
};

export const EXERCISE_TYPE_HELP_TEXT: Record<ExerciseType, string> = {
  "listen-choose-picture":
    "Uses lesson Listening audio; requires pictures (2-6) and questions with answer A-F.",
  "listen-decide-true-false-picture":
    "Uses lesson Listening audio; requires questions with picture URL + boolean answer.",
  "listen-decide-true-false-sentence":
    "Uses lesson Listening audio; requires questions with boolean answer. sentenceZh/sentenceEn and question zh/en may be added later. Pinyin is generated automatically.",
  "listen-choose-options":
    "Uses lesson Listening audio; requires questions with 2-6 options and answer A-F. passageZh/passageEn and question zh/en may be added later; pinyin is generated automatically.",
  "read-choose-picture":
    "Requires pictures (2-6) and questions with answer A-F.",
  "read-decide-true-false-sentence":
    "Requires questions with sentenceZh/sentenceEn plus question zh/en and boolean answer. Pinyin is generated automatically.",
  "read-choose-options": "Requires questions with 2-6 options and answer A-F.",
  "fill-the-blanks":
    "Requires options with order A-F and questions where answer is one of those order letters.",
  "match-sentences":
    "Requires options with order A-F and questions with answer A-F.",
  "rearrange-words":
    "Requires questions with ordered words array; sentenceZh/sentenceEn are supported for learner feedback and pinyin is generated automatically.",
  "rearrange-sentences":
    "Requires questions with sentence fragments in sentences[] using order labels like A/B/C..., plus answerSequence (for example BAC) or answerOrder array with matching labels.",
  "picture-to-sentence":
    "Requires questions with one word object (word.zh) and answer sentenceZh (sentencePinyin auto-generated). Picture references may be added later.",
  "choose-right-answers":
    "Requires grouped passage entries in questions[]; each passage can include multiple sub-questions with 2-6 options and answers A-F.",
};

export function requiresExerciseAudio(_type: ExerciseType) {
  return false;
}

export const emptyExerciseItem: CreateExercisesValues["items"][number] = {
  type: defaultExerciseType,
  section: getDefaultExerciseSection(defaultExerciseType),
  titleZh: "",
  titleEn: "",
  order: 1,
  audioUrl: "",
  payloadJson: getExercisePayloadTemplate(defaultExerciseType),
};
