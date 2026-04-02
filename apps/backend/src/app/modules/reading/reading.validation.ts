import { z } from "zod";

export const ReadingContentBlockSchema = z.object({
  narrator: z.string().optional(),
  textZh: z.string().min(1),
  textEn: z.string().default(""),
  textPinyin: z.string().default(""),
  textAudio: z.string().url().optional(),
  order: z.number().int().min(0),
});

export const ReadingBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1),
  titleZh: z.string().min(1),
  titleEn: z.string().default(""),
  titlePinyin: z.string().default(""),
  listeningUrl: z.string().url().optional(),
  order: z.number().int().min(0),
  content: z.array(ReadingContentBlockSchema).default([]),
});

export const CreateReadingSchema = z.object({ body: ReadingBodySchema });
export const UpdateReadingSchema = z.object({
  body: ReadingBodySchema.partial(),
});

const GenerateReadingLessonAudioBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1).optional(),
  voice: z.string().min(1).optional(),
  forceRegenerate: z.boolean().optional(),
});

export const GenerateReadingLessonAudioSchema = z.object({
  body: GenerateReadingLessonAudioBodySchema,
});

export const ReadingLessonAudioJobParamsSchema = z.object({
  params: z.object({
    jobId: z.string().min(1),
  }),
});
