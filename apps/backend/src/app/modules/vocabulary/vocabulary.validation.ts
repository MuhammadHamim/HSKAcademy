import { z } from "zod";

export const VocabularyBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1),
  reading: z.string().min(1).optional(),
  titleZh: z.string().min(1),
  pinyin: z.string().trim().optional(),
  titleEn: z.string().min(1),
  partsOfSpeech: z.string().min(1),
  audioUrl: z.string().url().optional(),
  order: z.number().int().min(0),
});

export const CreateVocabularySchema = z.object({ body: VocabularyBodySchema });
export const UpdateVocabularySchema = z.object({
  body: VocabularyBodySchema.partial(),
});

const GenerateVocabularyLessonAudioBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1).optional(),
  voice: z.string().min(1).optional(),
  forceRegenerate: z.boolean().optional(),
});

export const GenerateVocabularyLessonAudioSchema = z.object({
  body: GenerateVocabularyLessonAudioBodySchema,
});

export const VocabularyLessonAudioJobParamsSchema = z.object({
  params: z.object({
    jobId: z.string().min(1),
  }),
});
