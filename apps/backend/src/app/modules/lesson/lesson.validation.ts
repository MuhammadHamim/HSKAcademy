import { z } from "zod";

const LessonBody = z.object({
  course: z.string().min(1),
  slug: z.string().min(1),
  type: z.enum(["standard", "workbook"]).default("standard"),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().min(1),
  order: z.number().int().min(1),
  isPublished: z.boolean().default(false),
});

export const CreateLessonSchema = z.object({ body: LessonBody });
export const UpdateLessonSchema = z.object({ body: LessonBody.partial() });
