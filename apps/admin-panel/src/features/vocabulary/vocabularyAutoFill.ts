import { z } from "zod";
import {
  parseAutoFillJsonInput,
  safeParseAutoFillJsonInput,
} from "@/features/content/shared/autoFillJson";
import type { CourseBulkLessonItems } from "@/features/content/shared/courseBulkImport";
import { stringifyPrettyJson, toPinyin } from "@/features/content/shared/helpers";
import type { CreateVocabularyValues } from "./schemas";

const vocabularyAutoFillItemSchema = z
  .object({
    titleZh: z.string().trim().min(1),
    titleEn: z.string().trim().min(1),
    partsOfSpeech: z.string().trim().min(1),
    reading: z.string().trim().optional(),
    pinyin: z.string().trim().optional(),
    audioUrl: z.string().trim().optional(),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const vocabularyAutoFillJsonSchema = z
  .object({
    items: z.array(vocabularyAutoFillItemSchema).min(1),
  })
  .strict();

const vocabularyCourseLessonSchema = z
  .object({
    lessonOrder: z.coerce.number().int().min(1),
    items: z.array(vocabularyAutoFillItemSchema).min(1),
  })
  .strict();

const vocabularyCourseAutoFillJsonSchema = z
  .object({
    lessons: z.array(vocabularyCourseLessonSchema).min(1),
  })
  .strict();

type VocabularyDraft = z.infer<typeof vocabularyAutoFillItemSchema>;
type VocabularyCourseLessonDraft = z.infer<typeof vocabularyCourseLessonSchema>;

export type VocabularyParseResult = {
  items: VocabularyDraft[];
  errorMessage: string | null;
};

export type VocabularyCourseParseResult = {
  lessons: VocabularyCourseLessonDraft[];
  itemCount: number;
  errorMessage: string | null;
};

type BuildVocabularyOptions = {
  defaultReading?: string;
  readingIdsByOrder?: Record<number, string>;
};

function resolveVocabularyPinyin(titleZh: string, pinyinValue?: string) {
  const normalized = typeof pinyinValue === "string" ? pinyinValue.trim() : "";
  return normalized || toPinyin(titleZh);
}

function resolveVocabularyReading(
  readingValue: string | undefined,
  options?: BuildVocabularyOptions,
) {
  const normalized = typeof readingValue === "string" ? readingValue.trim() : "";
  if (!normalized) {
    return options?.defaultReading?.trim() || "";
  }

  if (/^\d+$/.test(normalized)) {
    const readingOrder = Number(normalized);
    const readingId = options?.readingIdsByOrder?.[readingOrder];
    if (!readingId) {
      throw new Error(
        `Reading number ${readingOrder} was not found in the selected lesson.`,
      );
    }

    return readingId;
  }

  return normalized;
}

export const VOCABULARY_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  items: [
    {
      reading: "1",
      titleZh: "锻炼",
      titleEn: "exercise, to work out",
      partsOfSpeech: "verb",
    },
    {
      reading: "1",
      titleZh: "眼镜",
      titleEn: "glasses, eyeglasses",
      partsOfSpeech: "noun",
    },
  ],
});

export const VOCABULARY_COURSE_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  lessons: [
    {
      lessonOrder: 1,
      items: [
        {
          reading: "1",
          titleZh: "锻炼",
          titleEn: "exercise, to work out",
          partsOfSpeech: "verb",
        },
      ],
    },
    {
      lessonOrder: 2,
      items: [
        {
          reading: "1",
          titleZh: "眼镜",
          titleEn: "glasses, eyeglasses",
          partsOfSpeech: "noun",
        },
      ],
    },
  ],
});

function assertUniqueLessonOrders(lessons: VocabularyCourseLessonDraft[]) {
  const seen = new Set<number>();
  const duplicates: number[] = [];

  for (const lesson of lessons) {
    const order = Math.trunc(lesson.lessonOrder);
    if (seen.has(order)) {
      duplicates.push(order);
      continue;
    }

    seen.add(order);
  }

  if (duplicates.length > 0) {
    throw new Error(
      `Duplicate lessonOrder found: ${Array.from(new Set(duplicates))
        .sort((left, right) => left - right)
        .join(", ")}`,
    );
  }
}

export function parseVocabularyPasteText(input: string) {
  return parseAutoFillJsonInput(
    input,
    vocabularyAutoFillJsonSchema,
    "Vocabulary auto-fill",
  ).items;
}

export function parseVocabularyCoursePasteText(input: string) {
  const parsed = parseAutoFillJsonInput(
    input,
    vocabularyCourseAutoFillJsonSchema,
    "Vocabulary course auto-fill",
  );

  assertUniqueLessonOrders(parsed.lessons);

  return parsed.lessons;
}

export function analyzeVocabularyPasteText(
  input: string,
): VocabularyParseResult {
  if (!input.trim()) {
    return {
      items: [],
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    vocabularyAutoFillJsonSchema,
    "Vocabulary auto-fill",
  );

  if (!parsed.ok) {
    return {
      items: [],
      errorMessage: parsed.error,
    };
  }

  return {
    items: parsed.data.items,
    errorMessage: null,
  };
}

export function analyzeVocabularyCoursePasteText(
  input: string,
): VocabularyCourseParseResult {
  if (!input.trim()) {
    return {
      lessons: [],
      itemCount: 0,
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    vocabularyCourseAutoFillJsonSchema,
    "Vocabulary course auto-fill",
  );

  if (!parsed.ok) {
    return {
      lessons: [],
      itemCount: 0,
      errorMessage: parsed.error,
    };
  }

  try {
    assertUniqueLessonOrders(parsed.data.lessons);
  } catch (error) {
    return {
      lessons: [],
      itemCount: 0,
      errorMessage: error instanceof Error ? error.message : "Invalid payload",
    };
  }

  return {
    lessons: parsed.data.lessons,
    itemCount: parsed.data.lessons.reduce(
      (sum, lesson) => sum + lesson.items.length,
      0,
    ),
    errorMessage: null,
  };
}

export function buildVocabularyItemsFromPaste(
  input: string,
  options?: BuildVocabularyOptions,
): CreateVocabularyValues["items"] {
  const drafts = parseVocabularyPasteText(input);

  return drafts.map((draft, index) => ({
    reading: resolveVocabularyReading(draft.reading, options),
    titleZh: draft.titleZh,
    pinyin: resolveVocabularyPinyin(draft.titleZh, draft.pinyin),
    titleEn: draft.titleEn,
    partsOfSpeech: draft.partsOfSpeech,
    audioUrl: draft.audioUrl ?? "",
    order: index + 1,
  }));
}

export function buildVocabularyCourseItemsFromPaste(
  input: string,
  options?: {
    readingIdsByLessonOrder?: Record<number, Record<number, string>>;
  },
): Array<CourseBulkLessonItems<CreateVocabularyValues["items"][number]>> {
  const lessons = parseVocabularyCoursePasteText(input);

  return lessons
    .slice()
    .sort((left, right) => left.lessonOrder - right.lessonOrder)
    .map((lesson) => ({
      lessonOrder: lesson.lessonOrder,
      items: lesson.items.map((draft, index) => ({
        reading: resolveVocabularyReading(draft.reading, {
          readingIdsByOrder:
            options?.readingIdsByLessonOrder?.[lesson.lessonOrder],
        }),
        titleZh: draft.titleZh,
        pinyin: resolveVocabularyPinyin(draft.titleZh, draft.pinyin),
        titleEn: draft.titleEn,
        partsOfSpeech: draft.partsOfSpeech,
        audioUrl: draft.audioUrl ?? "",
        order: index + 1,
      })),
    }));
}
