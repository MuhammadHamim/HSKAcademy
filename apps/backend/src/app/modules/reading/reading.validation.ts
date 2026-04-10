import { z } from "zod";

export const ReadingContentBlockSchema = z.object({
  narrator: z.string().optional(),
  textZh: z.string().min(1),
  textEn: z.string().default(""),
  textPinyin: z.string().trim().optional(),
  textAudio: z.string().url().optional(),
  order: z.number().int().min(0),
});

export const ReadingListeningAudioMetaSchema = z.object({
  sourceFileName: z.string().min(1).optional(),
  source: z.string().min(1).optional(),
  purpose: z.string().min(1).optional(),
  uploadScopeKey: z.string().min(1).optional(),
  courseId: z.string().min(1).optional(),
  lessonOrder: z.number().int().min(1).optional(),
  readingOrder: z.number().int().min(1).optional(),
  cloudinaryPublicId: z.string().min(1).optional(),
  assignedAt: z.string().datetime().optional(),
});

export const ReadingBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1),
  titleZh: z.string().min(1),
  titleEn: z.string().default(""),
  titlePinyin: z.string().trim().optional(),
  listeningUrl: z.string().url().optional(),
  listeningAudioMeta: ReadingListeningAudioMetaSchema.optional(),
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
