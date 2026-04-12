import { z } from "zod";
import {
  parseAutoFillJsonInput,
  safeParseAutoFillJsonInput,
} from "@/features/content/shared/autoFillJson";
import type { CourseBulkLessonItems } from "@/features/content/shared/courseBulkImport";
import {
  stringifyPrettyJson,
  toPinyin,
} from "@/features/content/shared/helpers";
import type { CreateGrammarValues } from "./schemas";

const grammarAutoFillExampleSchema = z
  .object({
    textZh: z.string().trim().min(1),
    textEn: z.string().trim().min(1),
    textPinyin: z.string().trim().optional(),
    textAudio: z.string().trim().optional(),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const grammarAutoFillItemSchema = z
  .object({
    reading: z.string().trim().optional(),
    title: z.string().trim().min(1),
    explanation: z.string().trim().min(1),
    structure: z.string().trim().min(1),
    examples: z.array(grammarAutoFillExampleSchema).min(1),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const grammarAutoFillJsonSchema = z
  .object({
    items: z.array(grammarAutoFillItemSchema).min(1),
  })
  .strict();

const grammarCourseLessonSchema = z
  .object({
    lessonOrder: z.coerce.number().int().min(1),
    items: z.array(grammarAutoFillItemSchema).min(1),
  })
  .strict();

const grammarCourseAutoFillJsonSchema = z
  .object({
    lessons: z.array(grammarCourseLessonSchema).min(1),
  })
  .strict();

type GrammarDraft = z.infer<typeof grammarAutoFillItemSchema>;
type GrammarCourseLessonDraft = z.infer<typeof grammarCourseLessonSchema>;

function resolveExamplePinyin(textZh: string, textPinyin?: string) {
  const normalized = typeof textPinyin === "string" ? textPinyin.trim() : "";
  return normalized || toPinyin(textZh);
}

export type GrammarCourseParseResult = {
  lessons: GrammarCourseLessonDraft[];
  itemCount: number;
  errorMessage: string | null;
};

export const GRAMMAR_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  items: [
    {
      title: "Adjective Structure 又...又...",
      explanation:
        "Indicates that the subject has two qualities at the same time.",
      structure: "Subject + 又 + Adj1 + 又 + Adj2",
      examples: [
        {
          textZh: "他又年轻又帅。",
          textEn: "He is both young and handsome.",
        },
      ],
    },
  ],
});

export const GRAMMAR_COURSE_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  lessons: [
    {
      lessonOrder: 1,
      items: [
        {
          title: "Adjective Structure 又...又...",
          explanation:
            "Indicates that the subject has two qualities at the same time.",
          structure: "Subject + 又 + Adj1 + 又 + Adj2",
          examples: [
            {
              textZh: "他又年轻又帅。",
              textEn: "He is both young and handsome.",
            },
          ],
        },
      ],
    },
    {
      lessonOrder: 2,
      items: [
        {
          title: "Adverb 先...再...",
          explanation: "Expresses sequence of actions.",
          structure: "先 + Action1, 再 + Action2",
          examples: [
            {
              textZh: "我们先吃饭，再看电影。",
              textEn: "We eat first, then watch a movie.",
            },
          ],
        },
      ],
    },
  ],
});

function assertUniqueLessonOrders(lessons: GrammarCourseLessonDraft[]) {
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

function toHtmlParagraphs(text: string) {
  const normalized = text.trim();
  if (!normalized) return "";

  if (/<\/?(p|ul|ol|li|strong|em|br)[\s>]/i.test(normalized)) {
    return normalized;
  }

  return normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${line}</p>`)
    .join("");
}

export function parseGrammarPasteText(input: string): GrammarDraft[] {
  return parseAutoFillJsonInput(
    input,
    grammarAutoFillJsonSchema,
    "Grammar auto-fill",
  ).items;
}

export function parseGrammarCoursePasteText(input: string) {
  const parsed = parseAutoFillJsonInput(
    input,
    grammarCourseAutoFillJsonSchema,
    "Grammar course auto-fill",
  );

  assertUniqueLessonOrders(parsed.lessons);

  return parsed.lessons;
}

export function analyzeGrammarPasteText(input: string) {
  if (!input.trim()) {
    return {
      items: [] as GrammarDraft[],
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    grammarAutoFillJsonSchema,
    "Grammar auto-fill",
  );

  if (!parsed.ok) {
    return {
      items: [] as GrammarDraft[],
      errorMessage: parsed.error,
    };
  }

  return {
    items: parsed.data.items,
    errorMessage: null,
  };
}

export function analyzeGrammarCoursePasteText(
  input: string,
): GrammarCourseParseResult {
  if (!input.trim()) {
    return {
      lessons: [],
      itemCount: 0,
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    grammarCourseAutoFillJsonSchema,
    "Grammar course auto-fill",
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

export function buildGrammarItemsFromPaste(
  input: string,
): CreateGrammarValues["items"] {
  const drafts = parseGrammarPasteText(input);

  return drafts.map((draft, draftIndex) => ({
    reading: draft.reading ?? "",
    title: draft.title,
    order: draftIndex + 1,
    explanation: toHtmlParagraphs(draft.explanation),
    structure: draft.structure,
    examples: draft.examples.map((example, lineIndex) => ({
      textZh: example.textZh,
      textPinyin: resolveExamplePinyin(example.textZh, example.textPinyin),
      textEn: example.textEn,
      textAudio: example.textAudio ?? "",
      order: lineIndex + 1,
    })),
  }));
}

export function buildGrammarCourseItemsFromPaste(
  input: string,
): Array<CourseBulkLessonItems<CreateGrammarValues["items"][number]>> {
  const lessons = parseGrammarCoursePasteText(input);

  return lessons
    .slice()
    .sort((left, right) => left.lessonOrder - right.lessonOrder)
    .map((lesson) => ({
      lessonOrder: lesson.lessonOrder,
      items: lesson.items.map((draft, draftIndex) => ({
        reading: draft.reading ?? "",
        title: draft.title,
        order: draftIndex + 1,
        explanation: toHtmlParagraphs(draft.explanation),
        structure: draft.structure,
        examples: draft.examples.map((example, lineIndex) => ({
          textZh: example.textZh,
          textPinyin: resolveExamplePinyin(example.textZh, example.textPinyin),
          textEn: example.textEn,
          textAudio: example.textAudio ?? "",
          order: lineIndex + 1,
        })),
      })),
    }));
}
