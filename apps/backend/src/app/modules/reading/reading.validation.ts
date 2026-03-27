import { z } from "zod";

export const ReadingContentBlockSchema = z.object({
  narrator: z.string().optional(),
  textZh: z.string().min(1),
  textEn: z.string().min(1),
  textPinyin: z.string().min(1),
  textAudio: z.string().url().optional(),
  order: z.number().int().min(0),
});

export const ReadingBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().min(1),
  listeningUrl: z.string().url().optional(),
  order: z.number().int().min(0),
  content: z.array(ReadingContentBlockSchema).default([]),
});

export const CreateReadingSchema = z.object({ body: ReadingBodySchema });
export const UpdateReadingSchema = z.object({
  body: ReadingBodySchema.partial(),
});
