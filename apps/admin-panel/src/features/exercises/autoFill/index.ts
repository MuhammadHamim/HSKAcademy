import type { ExerciseType } from "@repo/types";
import { z } from "zod";
import { parseAutoFillJsonInput } from "@/features/content/shared/autoFillJson";
import {
  getExercisePayloadTemplate,
  parseJsonObject,
  stringifyPrettyJson,
} from "@/features/content/shared/helpers";
import {
  formatPayloadValidationErrors,
  validateExercisePayload,
} from "@/features/exercises/payloadValidation";
import { EXERCISE_REQUIRED_PAYLOAD_KEYS } from "@/features/exercises/schemas";
import type {
  ExerciseAutoFillParseOptions,
  ExerciseAutoFillResult,
} from "./types";

const SUPPORTED_EXERCISE_TYPES = new Set<ExerciseType>(
  Object.keys(EXERCISE_REQUIRED_PAYLOAD_KEYS) as ExerciseType[],
);

const exerciseAutoFillJsonSchema = z
  .object({
    titleZh: z.string().trim().min(1),
    titleEn: z.string().trim().min(1),
    payloadPatch: z.record(z.string(), z.unknown()),
    summary: z.string().trim().optional(),
  })
  .strict();

const EXERCISE_JSON_TITLE_DEFAULTS: Partial<
  Record<ExerciseType, { titleZh: string; titleEn: string }>
> = {
  "listen-choose-picture": {
    titleZh: "第1-5题：听对话，选择与对话内容一致的图片",
    titleEn: "Questions 1-5: Choose the right picture for each dialogue.",
  },
  "listen-choose-options": {
    titleZh: "第11-15题：听短对话，选择正确答案",
    titleEn: "Questions 11-15: Listen to short dialogues and choose answers.",
  },
  "read-choose-picture": {
    titleZh: "第16-20题：看图片，选择与句子内容一致的图片",
    titleEn: "Questions 16-20: Choose the matching picture for each sentence.",
  },
  "listen-decide-true-false-picture": {
    titleZh: "第1-5题：听句子，判断图片正误",
    titleEn: "Questions 1-5: Decide whether each picture matches the sentence.",
  },
  "listen-decide-true-false-sentence": {
    titleZh: "第6-10题：听句子，判断对错",
    titleEn: "Questions 6-10: Decide whether each statement is true or false.",
  },
  "read-decide-true-false-sentence": {
    titleZh: "第26-30题：判断下列句子的意思是否正确",
    titleEn: "Questions 26-30: Decide whether each inference is true or false.",
  },
  "choose-right-answers": {
    titleZh: "第31-35题：选择正确答案",
    titleEn: "Questions 31-35: Choose the right answers.",
  },
  "fill-the-blanks": {
    titleZh: "第26-30题：用合适的词语填空",
    titleEn: "Questions 26-30: Fill in the blanks with the correct words.",
  },
  "match-sentences": {
    titleZh: "第21-25题：选择合适的问答",
    titleEn: "Questions 21-25: Match dialogue parts.",
  },
  "rearrange-words": {
    titleZh: "第36-40题：连词成句",
    titleEn: "Questions 36-40: Rearrange words to form sentences.",
  },
};

function isMissingPayloadValue(value: unknown) {
  if (value == null) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim().length === 0;
  }

  return false;
}

function toRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {} as Record<string, unknown>;
  }

  return value as Record<string, unknown>;
}

function toObjectArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [] as Record<string, unknown>[];
  }

  return value
    .map((item) => toRecord(item))
    .filter((item) => Object.keys(item).length > 0);
}

function normalizeExampleByQuestionShape(
  example: Record<string, unknown>,
  firstQuestion: Record<string, unknown> | null,
  fallbackOrder: number,
) {
  const mergedExample = firstQuestion
    ? {
        ...firstQuestion,
        ...example,
      }
    : {
        ...example,
      };

  const rawOrder = mergedExample.order;
  const normalizedOrder =
    typeof rawOrder === "number" && Number.isFinite(rawOrder)
      ? Math.trunc(rawOrder)
      : fallbackOrder;

  return {
    ...mergedExample,
    order: normalizedOrder,
  };
}

function normalizeExamplesPayload(payloadPatch: Record<string, unknown>) {
  const normalizedPayload = {
    ...payloadPatch,
  };

  const questions = toObjectArray(payloadPatch.questions);
  const firstQuestion = questions[0] ?? null;

  const directExamples = toObjectArray(payloadPatch.examples).map(
    (example, index) =>
      normalizeExampleByQuestionShape(example, firstQuestion, index),
  );
  const directExample = toRecord(payloadPatch.example);

  const fallbackExample = questions[0]
    ? normalizeExampleByQuestionShape(questions[0], firstQuestion, 0)
    : null;

  const normalizedExample =
    Object.keys(directExample).length > 0
      ? normalizeExampleByQuestionShape(directExample, firstQuestion, 0)
      : directExamples[0]
        ? normalizeExampleByQuestionShape(directExamples[0], firstQuestion, 0)
        : fallbackExample;

  if (directExamples.length > 0) {
    normalizedPayload.examples = directExamples;
  }

  if (normalizedExample) {
    normalizedPayload.example = normalizedExample;
  }

  return normalizedPayload;
}

function toPayloadPatchTemplate(type: ExerciseType) {
  try {
    const payloadTemplate = parseJsonObject(getExercisePayloadTemplate(type));
    const exampleTemplate = toRecord(payloadTemplate.example);

    if (
      Object.keys(exampleTemplate).length > 0 &&
      !Array.isArray(payloadTemplate.examples)
    ) {
      payloadTemplate.examples = [exampleTemplate];
    }

    return payloadTemplate;
  } catch {
    return {};
  }
}

function validatePayloadPatch(
  type: ExerciseType,
  payloadPatch: Record<string, unknown>,
) {
  const requiredKeys = EXERCISE_REQUIRED_PAYLOAD_KEYS[type] ?? [];

  const missingKeys = requiredKeys.filter((key) =>
    isMissingPayloadValue(payloadPatch[key]),
  );

  if (missingKeys.length > 0) {
    throw new Error(
      `Exercise ${type} payloadPatch is missing required keys: ${missingKeys.join(", ")}`,
    );
  }

  const validation = validateExercisePayload(type, payloadPatch);
  if (validation.errors.length > 0) {
    throw new Error(
      `Exercise ${type} payloadPatch is invalid: ${formatPayloadValidationErrors(validation.errors)}`,
    );
  }
}

export function supportsExerciseAutoFill(type: ExerciseType) {
  return SUPPORTED_EXERCISE_TYPES.has(type);
}

export function getExerciseAutoFillHint(type: ExerciseType) {
  const requiredKeys = EXERCISE_REQUIRED_PAYLOAD_KEYS[type] ?? [];
  return `Paste strict JSON using { titleZh, titleEn, payloadPatch }. payloadPatch must include valid exercise payload for ${type}. You can provide either example or examples[] (array). Required keys: ${requiredKeys.join(", ")}.`;
}

export function getExerciseAutoFillTemplate(type: ExerciseType) {
  const titleDefaults = EXERCISE_JSON_TITLE_DEFAULTS[type] ?? {
    titleZh: "题目标题（中文）",
    titleEn: "Exercise title (English)",
  };

  return stringifyPrettyJson({
    titleZh: titleDefaults.titleZh,
    titleEn: titleDefaults.titleEn,
    payloadPatch: toPayloadPatchTemplate(type),
  });
}

export async function parseExerciseAutoFillText(
  type: ExerciseType,
  input: string,
  _options?: ExerciseAutoFillParseOptions,
): Promise<ExerciseAutoFillResult> {
  if (!supportsExerciseAutoFill(type)) {
    throw new Error(`Auto-fill is not available for "${type}" yet.`);
  }

  const parsed = parseAutoFillJsonInput(
    input,
    exerciseAutoFillJsonSchema,
    `Exercise ${type} auto-fill`,
  );

  const normalizedPayloadPatch = normalizeExamplesPayload(parsed.payloadPatch);

  validatePayloadPatch(type, normalizedPayloadPatch);

  const summary =
    parsed.summary ??
    `Auto-filled ${type} from JSON payloadPatch with schema validation.`;

  return {
    type,
    titleZh: parsed.titleZh,
    titleEn: parsed.titleEn,
    payloadPatch: normalizedPayloadPatch,
    summary,
  };
}
