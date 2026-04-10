import { z } from "zod";

const OptionalListeningAudioUrlSchema = z
  .string()
  .trim()
  .url()
  .or(z.literal(""))
  .optional();

const LessonBody = z.object({
  course: z.string().min(1),
  slug: z.string().min(1),
  type: z.enum(["standard", "workbook"]).default("standard"),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().trim().optional(),
  listeningAudioUrl: OptionalListeningAudioUrlSchema,
  order: z.number().int().min(1),
  isPublished: z.boolean().default(false),
});

export const CreateLessonSchema = z.object({ body: LessonBody });
export const UpdateLessonSchema = z.object({ body: LessonBody.partial() });
