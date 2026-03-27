import { z } from "zod";

export const lessonSchema = z.object({
  course: z.string().min(1),
  slug: z.string().min(1),
  type: z.enum(["standard", "workbook"]).default("standard"),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().min(1),
  order: z.coerce.number().int().min(1),
});

export const lessonFilterSchema = z.object({
  course: z.string().default(""),
});

export type LessonValues = z.infer<typeof lessonSchema>;
export type LessonFilterValues = z.infer<typeof lessonFilterSchema>;
