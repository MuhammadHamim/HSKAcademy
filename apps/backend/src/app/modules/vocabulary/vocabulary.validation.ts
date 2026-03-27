import { z } from "zod";

export const VocabularyBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1),
  reading: z.string().min(1).optional(),
  titleZh: z.string().min(1),
  pinyin: z.string().min(1),
  titleEn: z.string().min(1),
  partsOfSpeech: z.string().min(1),
  audioUrl: z.string().url().optional(),
  order: z.number().int().min(0),
});

export const CreateVocabularySchema = z.object({ body: VocabularyBodySchema });
export const UpdateVocabularySchema = z.object({
  body: VocabularyBodySchema.partial(),
});
