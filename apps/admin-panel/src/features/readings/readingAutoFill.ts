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
import type { CreateReadingsValues } from "./schemas";

type ReadingLineDraft = {
  narrator?: string;
  textZh: string;
  textEn?: string;
  textPinyin?: string;
  textAudio?: string;
};

type ReadingSectionDraft = {
  titleZh: string;
  titleEn?: string;
  titlePinyin?: string;
  listeningUrl?: string;
  lines: ReadingLineDraft[];
};

const readingAutoFillLineSchema = z
  .object({
    narrator: z.string().trim().optional(),
    textZh: z.string().trim().min(1),
    textEn: z.string().trim().optional(),
    textPinyin: z.string().trim().optional(),
    textAudio: z.string().trim().optional(),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const readingAutoFillItemSchema = z
  .object({
    titleZh: z.string().trim().min(1),
    titleEn: z.string().trim().optional(),
    titlePinyin: z.string().trim().optional(),
    listeningUrl: z.string().trim().optional(),
    lines: z.array(readingAutoFillLineSchema).min(1),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const readingAutoFillJsonSchema = z
  .object({
    items: z.array(readingAutoFillItemSchema).min(1),
  })
  .strict();

const readingCourseLessonSchema = z
  .object({
    lessonOrder: z.coerce.number().int().min(1),
    items: z.array(readingAutoFillItemSchema).min(1),
  })
  .strict();

const readingCourseAutoFillJsonSchema = z
  .object({
    lessons: z.array(readingCourseLessonSchema).min(1),
  })
  .strict();

type ReadingCourseLessonDraft = z.infer<typeof readingCourseLessonSchema>;

export type ReadingCourseParseResult = {
  lessons: ReadingCourseLessonDraft[];
  itemCount: number;
  lineCount: number;
  errorMessage: string | null;
};

export const READING_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  items: [
    {
      titleZh: "课文 1 谈周末的打算",
      titleEn: "Talking about plans for the weekend",
      lines: [
        {
          narrator: "小丽",
          textZh: "周末你有什么打算?",
          textEn: "What are your plans for the weekend?",
        },
        {
          narrator: "小刚",
          textZh: "我早就想好了,请你吃饭、看电影、喝咖啡。",
          textEn:
            "I've already planned it: dinner, a movie, and coffee with you.",
        },
      ],
    },
  ],
});

export const READING_COURSE_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  lessons: [
    {
      lessonOrder: 1,
      items: [
        {
          titleZh: "课文 1 谈周末的打算",
          titleEn: "Talking about plans for the weekend",
          lines: [
            {
              narrator: "小丽",
              textZh: "周末你有什么打算?",
              textEn: "What are your plans for the weekend?",
            },
          ],
        },
      ],
    },
    {
      lessonOrder: 2,
      items: [
        {
          titleZh: "课文 2 去图书馆",
          titleEn: "Going to the library",
          lines: [
            {
              narrator: "小王",
              textZh: "我们一起去图书馆吧。",
              textEn: "Let's go to the library together.",
            },
          ],
        },
      ],
    },
  ],
});

function assertUniqueLessonOrders(lessons: ReadingCourseLessonDraft[]) {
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

export function parseReadingPasteText(input: string): ReadingSectionDraft[] {
  return parseAutoFillJsonInput(
    input,
    readingAutoFillJsonSchema,
    "Reading auto-fill",
  ).items;
}

export function parseReadingCoursePasteText(input: string) {
  const parsed = parseAutoFillJsonInput(
    input,
    readingCourseAutoFillJsonSchema,
    "Reading course auto-fill",
  );

  assertUniqueLessonOrders(parsed.lessons);

  return parsed.lessons;
}

export function analyzeReadingPasteText(input: string) {
  if (!input.trim()) {
    return {
      items: [] as ReadingSectionDraft[],
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    readingAutoFillJsonSchema,
    "Reading auto-fill",
  );

  if (!parsed.ok) {
    return {
      items: [] as ReadingSectionDraft[],
      errorMessage: parsed.error,
    };
  }

  return {
    items: parsed.data.items,
    errorMessage: null,
  };
}

export function analyzeReadingCoursePasteText(
  input: string,
): ReadingCourseParseResult {
  if (!input.trim()) {
    return {
      lessons: [],
      itemCount: 0,
      lineCount: 0,
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    readingCourseAutoFillJsonSchema,
    "Reading course auto-fill",
  );

  if (!parsed.ok) {
    return {
      lessons: [],
      itemCount: 0,
      lineCount: 0,
      errorMessage: parsed.error,
    };
  }

  try {
    assertUniqueLessonOrders(parsed.data.lessons);
  } catch (error) {
    return {
      lessons: [],
      itemCount: 0,
      lineCount: 0,
      errorMessage: error instanceof Error ? error.message : "Invalid payload",
    };
  }

  const itemCount = parsed.data.lessons.reduce(
    (sum, lesson) => sum + lesson.items.length,
    0,
  );
  const lineCount = parsed.data.lessons.reduce(
    (sum, lesson) =>
      sum +
      lesson.items.reduce((itemSum, item) => itemSum + item.lines.length, 0),
    0,
  );

  return {
    lessons: parsed.data.lessons,
    itemCount,
    lineCount,
    errorMessage: null,
  };
}

export function buildReadingItemsFromPaste(
  input: string,
): CreateReadingsValues["items"] {
  const sections = parseReadingPasteText(input);

  return sections.map((section, sectionIndex) => ({
    titleZh: section.titleZh,
    titleEn: section.titleEn ?? "",
    titlePinyin: section.titlePinyin?.trim() || toPinyin(section.titleZh),
    listeningUrl: section.listeningUrl ?? "",
    order: sectionIndex + 1,
    content: section.lines.map((line, lineIndex) => ({
      narrator: line.narrator ?? "",
      textZh: line.textZh,
      textEn: line.textEn ?? "",
      textPinyin: line.textPinyin?.trim() || toPinyin(line.textZh),
      textAudio: line.textAudio ?? "",
      order: lineIndex + 1,
    })),
  }));
}

export function buildReadingCourseItemsFromPaste(
  input: string,
): Array<CourseBulkLessonItems<CreateReadingsValues["items"][number]>> {
  const lessons = parseReadingCoursePasteText(input);

  return lessons
    .slice()
    .sort((left, right) => left.lessonOrder - right.lessonOrder)
    .map((lesson) => ({
      lessonOrder: lesson.lessonOrder,
      items: lesson.items.map((section, sectionIndex) => ({
        titleZh: section.titleZh,
        titleEn: section.titleEn ?? "",
        titlePinyin: section.titlePinyin?.trim() || toPinyin(section.titleZh),
        listeningUrl: section.listeningUrl ?? "",
        order: sectionIndex + 1,
        content: section.lines.map((line, lineIndex) => ({
          narrator: line.narrator ?? "",
          textZh: line.textZh,
          textEn: line.textEn ?? "",
          textPinyin: line.textPinyin?.trim() || toPinyin(line.textZh),
          textAudio: line.textAudio ?? "",
          order: lineIndex + 1,
        })),
      })),
    }));
}

export function countMissingDraftFields(values: CreateReadingsValues) {
  let missingTitleEn = 0;
  let missingTitlePinyin = 0;
  let missingTextEn = 0;
  let missingTextPinyin = 0;

  for (const item of values.items) {
    if (!item.titleEn.trim()) missingTitleEn += 1;
    if (!item.titlePinyin.trim()) missingTitlePinyin += 1;

    for (const block of item.content) {
      if (!block.textEn.trim()) missingTextEn += 1;
      if (!block.textPinyin.trim()) missingTextPinyin += 1;
    }
  }

  return {
    missingTitleEn,
    missingTitlePinyin,
    missingTextEn,
    missingTextPinyin,
    totalMissing:
      missingTitleEn + missingTitlePinyin + missingTextEn + missingTextPinyin,
  };
}
