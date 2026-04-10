import { z } from "zod";
import {
  parseAutoFillJsonInput,
  safeParseAutoFillJsonInput,
} from "@/features/content/shared/autoFillJson";
import { stringifyPrettyJson } from "@/features/content/shared/helpers";

const lessonBulkItemSchema = z
  .object({
    slug: z.string().trim().min(1),
    type: z.enum(["standard", "workbook"]).optional().default("standard"),
    titleZh: z.string().trim().min(1),
    titlePinyin: z.string().trim().optional(),
    titleEn: z.string().trim().min(1),
    listeningAudioUrl: z.string().trim().optional(),
    order: z.coerce.number().int().min(1),
  })
  .strict();

const lessonBulkJsonSchema = z
  .object({
    items: z.array(lessonBulkItemSchema).min(1),
  })
  .strict();

type LessonBulkDraft = z.infer<typeof lessonBulkItemSchema>;

export type LessonBulkFormItem = {
  course: string;
  slug: string;
  type: "standard" | "workbook";
  titleZh: string;
  titlePinyin: string;
  titleEn: string;
  listeningAudioUrl: string;
  order: number;
};

export type LessonBulkPreview = {
  items: LessonBulkDraft[];
  errorMessage: string | null;
};

export const LESSON_BULK_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  items: [
    {
      slug: "hsk1-lesson-01",
      type: "standard",
      titleZh: "你好",
      titlePinyin: "ni hao",
      titleEn: "Hello",
      order: 1,
    },
    {
      slug: "hsk1-lesson-02",
      type: "standard",
      titleZh: "你叫什么名字",
      titlePinyin: "ni jiao shen me ming zi",
      titleEn: "What Is Your Name",
      order: 2,
    },
  ],
});

export function parseLessonBulkPasteJson(input: string) {
  return parseAutoFillJsonInput(
    input,
    lessonBulkJsonSchema,
    "Lesson bulk auto-fill",
  ).items;
}

export function analyzeLessonBulkPasteJson(input: string): LessonBulkPreview {
  if (!input.trim()) {
    return {
      items: [],
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    lessonBulkJsonSchema,
    "Lesson bulk auto-fill",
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

export function buildLessonBulkItemsFromJson(
  input: string,
  options: {
    defaultCourseId: string;
  },
): LessonBulkFormItem[] {
  const drafts = parseLessonBulkPasteJson(input);

  return drafts.map((draft, index) => ({
    course: options.defaultCourseId,
    slug: draft.slug,
    type: draft.type,
    titleZh: draft.titleZh,
    titlePinyin: draft.titlePinyin ?? "",
    titleEn: draft.titleEn,
    listeningAudioUrl: draft.listeningAudioUrl ?? "",
    order: Number.isFinite(draft.order) ? draft.order : index + 1,
  }));
}
