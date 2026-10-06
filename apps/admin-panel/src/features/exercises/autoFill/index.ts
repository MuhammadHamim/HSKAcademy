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

const lessonExerciseAutoFillItemSchema = z
  .object({
    type: z.custom<ExerciseType>((value) =>
      typeof value === "string"
        ? SUPPORTED_EXERCISE_TYPES.has(value as ExerciseType)
        : false,
    ),
    titleZh: z.string().trim().min(1),
    titleEn: z.string().trim().min(1),
    order: z.coerce.number().int().min(1).optional(),
    payloadPatch: z.record(z.string(), z.unknown()),
    summary: z.string().trim().optional(),
  })
  .strict();

const lessonExerciseAutoFillJsonSchema = z
  .object({
    items: z.array(lessonExerciseAutoFillItemSchema).min(1),
  })
  .strict();

const DEFAULT_HSK4_EXERCISE_ORDER_SEQUENCE: ReadonlyArray<ExerciseType> = [
  "listen-decide-true-false-sentence",
  "listen-choose-options",
  "listen-choose-options",
  "fill-the-blanks",
  "fill-the-blanks",
  "rearrange-sentences",
  "choose-right-answers",
  "rearrange-words",
  "picture-to-sentence",
];

type CanonicalOrdersByType = Map<ExerciseType, number[]>;

function normalizeRowTypes(
  rowTypes: ExerciseType[] | undefined,
): ExerciseType[] {
  if (!Array.isArray(rowTypes)) {
    return [];
  }

  return rowTypes.filter((type) => SUPPORTED_EXERCISE_TYPES.has(type));
}

function resolveEffectiveLessonRowTypes(
  rowTypes: ExerciseType[] | undefined,
): ExerciseType[] {
  const normalizedRowTypes = normalizeRowTypes(rowTypes);
  if (normalizedRowTypes.length > 0) {
    return normalizedRowTypes;
  }

  return [...DEFAULT_HSK4_EXERCISE_ORDER_SEQUENCE];
}

function buildCanonicalOrdersByType(
  types: ExerciseType[],
): CanonicalOrdersByType {
  return types.reduce((acc, type, index) => {
    const existing = acc.get(type) ?? [];
    existing.push(index + 1);
    acc.set(type, existing);
    return acc;
  }, new Map<ExerciseType, number[]>());
}

function formatTypeSequence(types: ExerciseType[]) {
  return types.map((type, index) => `${index + 1}.${type}`).join(" -> ");
}

function resolveCanonicalOrderByTypeOccurrence(
  type: ExerciseType,
  occurrence: number,
  canonicalOrdersByType: CanonicalOrdersByType,
) {
  const orders = canonicalOrdersByType.get(type) ?? [];
  return orders[occurrence];
}

function normalizeLessonItemOrders(
  items: Array<z.infer<typeof lessonExerciseAutoFillItemSchema>>,
  canonicalOrdersByType: CanonicalOrdersByType,
) {
  const occurrenceByType = new Map<ExerciseType, number>();

  return items.map((item, index) => {
    const occurrence = occurrenceByType.get(item.type) ?? 0;
    occurrenceByType.set(item.type, occurrence + 1);

    const explicitOrder =
      typeof item.order === "number" && Number.isFinite(item.order)
        ? Math.trunc(item.order)
        : undefined;
    const canonicalOrder = resolveCanonicalOrderByTypeOccurrence(
      item.type,
      occurrence,
      canonicalOrdersByType,
    );
    const fallbackOrder = canonicalOrder ?? index + 1;

    return {
      ...item,
      order: explicitOrder ?? fallbackOrder,
    };
  });
}

function assertUniqueLessonExerciseOrders(
  items: Array<{ order: number; type: ExerciseType }>,
) {
  const seen = new Set<number>();
  const duplicates: number[] = [];

  for (const item of items) {
    if (seen.has(item.order)) {
      duplicates.push(item.order);
      continue;
    }

    seen.add(item.order);
  }

  if (duplicates.length > 0) {
    throw new Error(
      `Duplicate exercise order found: ${Array.from(new Set(duplicates))
        .sort((left, right) => left - right)
        .join(", ")}`,
    );
  }
}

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
  "rearrange-sentences": {
    titleZh: "第31-34题：排列句序",
    titleEn: "Questions 31-34: Rearrange sentences into the correct order.",
  },
  "picture-to-sentence": {
    titleZh: "第49-50题：看图，用词造句",
    titleEn:
      "Questions 49-50: Look at the picture and make a sentence with the given words.",
  },
};

export type LessonExerciseAutoFillItem = {
  type: ExerciseType;
  order: number;
  titleZh: string;
  titleEn: string;
  payloadPatch: Record<string, unknown>;
  summary: string;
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

  const directExamples = toObjectArray(payloadPatch.examples).map(
    (example, index) => normalizeExampleByQuestionShape(example, null, index),
  );
  const directExample = toRecord(payloadPatch.example);

  const normalizedExamples =
    directExamples.length > 0
      ? directExamples
      : Object.keys(directExample).length > 0
        ? [normalizeExampleByQuestionShape(directExample, null, 0)]
        : [];

  normalizedPayload.examples = normalizedExamples;
  delete normalizedPayload.example;

  return normalizedPayload;
}

function normalizeExercisePayloadAliases(
  type: ExerciseType,
  payloadPatch: Record<string, unknown>,
) {
  if (
    type !== "listen-decide-true-false-sentence" &&
    type !== "read-decide-true-false-sentence"
  ) {
    return payloadPatch;
  }

  const normalizeEntry = (value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return value;
    }

    const entry = { ...(value as Record<string, unknown>) };
    if (
      typeof entry.sentenceZh !== "string" ||
      entry.sentenceZh.trim().length === 0
    ) {
      entry.sentenceZh = entry.zh;
    }
    if (
      typeof entry.sentenceEn !== "string" ||
      entry.sentenceEn.trim().length === 0
    ) {
      entry.sentenceEn = entry.en;
    }
    return entry;
  };

  return {
    ...payloadPatch,
    questions: Array.isArray(payloadPatch.questions)
      ? payloadPatch.questions.map(normalizeEntry)
      : payloadPatch.questions,
    examples: Array.isArray(payloadPatch.examples)
      ? payloadPatch.examples.map(normalizeEntry)
      : payloadPatch.examples,
  };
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

    if (!Array.isArray(payloadTemplate.examples)) {
      payloadTemplate.examples = [];
    }

    delete payloadTemplate.example;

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
  return `Paste strict JSON using { titleZh, titleEn, payloadPatch }. payloadPatch must include valid exercise payload for ${type}. Use examples[] (array). If example is provided, it will be converted to examples[]. Required keys: ${requiredKeys.join(", ")}.`;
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

export function getLessonExerciseAutoFillHint(types: ExerciseType[]) {
  const effectiveTypes = resolveEffectiveLessonRowTypes(types);
  const sequenceHint = formatTypeSequence(effectiveTypes);

  const uniqueTypes = Array.from(new Set(effectiveTypes));
  const requirements = uniqueTypes
    .map((type) => {
      const keys = EXERCISE_REQUIRED_PAYLOAD_KEYS[type] ?? [];
      return `${type}: ${keys.join(", ")}`;
    })
    .join(" | ");

  const isHsk4TestPaperSequence =
    effectiveTypes.length === 9 &&
    effectiveTypes.join(",") ===
      [
        "listen-decide-true-false-sentence",
        "listen-choose-options",
        "listen-choose-options",
        "fill-the-blanks",
        "fill-the-blanks",
        "rearrange-sentences",
        "choose-right-answers",
        "rearrange-words",
        "picture-to-sentence",
      ].join(",");

  const hsk4QuestionCountHint = isHsk4TestPaperSequence
    ? " For the HSK4 test paper use 9 items with question counts 10, 15, 20, 5, 5, 10, 20, 10, 5 in that order."
    : "";

  return `Paste strict JSON using { items: [{ type, order, titleZh, titleEn, payloadPatch }] }. Use one items[] entry per question group, not per individual question. Keep repeated exercise types as separate entries and put that group's questions inside payloadPatch.questions. Items are normalized by row sequence: ${sequenceHint}. Current row types: ${uniqueTypes.join(", ")}. Required payload keys by type: ${requirements}.${hsk4QuestionCountHint} Keep examples[] as the example question for each group.`;
}

export function getLessonExerciseAutoFillTemplate(types: ExerciseType[]) {
  const effectiveTypes = resolveEffectiveLessonRowTypes(types);
  const canonicalOrdersByType = buildCanonicalOrdersByType(effectiveTypes);

  const occurrenceByType = new Map<ExerciseType, number>();

  return stringifyPrettyJson({
    items: effectiveTypes.map((type, index) => {
      const occurrence = occurrenceByType.get(type) ?? 0;
      occurrenceByType.set(type, occurrence + 1);

      const normalizedOrder =
        resolveCanonicalOrderByTypeOccurrence(
          type,
          occurrence,
          canonicalOrdersByType,
        ) ?? index + 1;

      const template = parseJsonObject(getExerciseAutoFillTemplate(type));
      return {
        type,
        order: normalizedOrder,
        titleZh: typeof template.titleZh === "string" ? template.titleZh : "",
        titleEn: typeof template.titleEn === "string" ? template.titleEn : "",
        payloadPatch: toRecord(template.payloadPatch),
      };
    }),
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

  const normalizedPayloadPatch = normalizeExercisePayloadAliases(
    type,
    normalizeExamplesPayload(parsed.payloadPatch),
  );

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

export async function parseLessonExerciseAutoFillText(
  input: string,
  options?: {
    rowTypes?: ExerciseType[];
  },
): Promise<LessonExerciseAutoFillItem[]> {
  const parsed = parseAutoFillJsonInput(
    input,
    lessonExerciseAutoFillJsonSchema,
    "Exercise lesson auto-fill",
  );

  const canonicalOrdersByType = buildCanonicalOrdersByType(
    resolveEffectiveLessonRowTypes(options?.rowTypes),
  );

  const normalizedOrderedItems = normalizeLessonItemOrders(
    parsed.items,
    canonicalOrdersByType,
  )
    .slice()
    .sort((left, right) => left.order - right.order);

  assertUniqueLessonExerciseOrders(normalizedOrderedItems);

  return normalizedOrderedItems.map((item) => {
    if (!supportsExerciseAutoFill(item.type)) {
      throw new Error(`Auto-fill is not available for "${item.type}" yet.`);
    }

    const normalizedPayloadPatch = normalizeExercisePayloadAliases(
      item.type,
      normalizeExamplesPayload(item.payloadPatch),
    );
    validatePayloadPatch(item.type, normalizedPayloadPatch);

    return {
      type: item.type,
      order: item.order,
      titleZh: item.titleZh,
      titleEn: item.titleEn,
      payloadPatch: normalizedPayloadPatch,
      summary:
        item.summary ??
        `Auto-filled ${item.type} from lesson combined payloadPatch.`,
    };
  });
}
