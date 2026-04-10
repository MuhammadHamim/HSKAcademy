import { z } from "zod";

export const GrammarExampleSchema = z.object({
  textZh: z.string().min(1),
  textEn: z.string().min(1),
  textPinyin: z.string().trim().optional(),
  textAudio: z.string().url().optional(),
  order: z.number().int().min(0),
});

export const GrammarBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1),
  reading: z.string().min(1).optional(),
  title: z.string().min(1),
  order: z.number().int().min(0),
  explanation: z.string().min(1),
  structure: z.string().min(1),
  examples: z.array(GrammarExampleSchema).default([]),
});

export const CreateGrammarSchema = z.object({ body: GrammarBodySchema });
export const UpdateGrammarSchema = z.object({
  body: GrammarBodySchema.partial(),
});

const GenerateGrammarLessonAudioBodySchema = z.object({
  course: z.string().min(1),
  lesson: z.string().min(1).optional(),
  voice: z.string().min(1).optional(),
  forceRegenerate: z.boolean().optional(),
});

export const GenerateGrammarLessonAudioSchema = z.object({
  body: GenerateGrammarLessonAudioBodySchema,
});

export const GrammarLessonAudioJobParamsSchema = z.object({
  params: z.object({
    jobId: z.string().min(1),
  }),
});
