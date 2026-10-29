import { z } from "zod";

const CourseBodySchema = z.object({
  name: z.string().min(1),
  slug: z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with hyphens"),
  level: z.number().int().min(1).max(9),
  version: z.enum(["HSK2.0", "HSK3.0"]).default("HSK2.0"),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().trim().optional(),
  description: z.string().default(""),
  isPublished: z.boolean().default(false),
  order: z.number().int().default(0),
});

export const CreateCourseSchema = z.object({ body: CourseBodySchema });
export const UpdateCourseSchema = z.object({
  body: CourseBodySchema.partial(),
});
