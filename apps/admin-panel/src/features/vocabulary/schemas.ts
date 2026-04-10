import { z } from "zod";

export const vocabularyItemSchema = z.object({
  reading: z.string().default(""),
  titleZh: z.string().min(1),
  pinyin: z.string().default(""),
  titleEn: z.string().min(1),
  partsOfSpeech: z.string().min(1),
  audioUrl: z.string().default(""),
  order: z.coerce.number().int().min(0),
});

export const createVocabularySchema = z.object({
  items: z.array(vocabularyItemSchema).min(1),
});

export const importVocabularySchema = z.object({
  dryRun: z.boolean().default(false),
  payloadText: z.string().min(2),
  payloadFile: z
    .custom<File | null>((value) => value === null || value instanceof File, {
      message: "Invalid file",
    })
    .nullable(),
});

export type CreateVocabularyValues = z.infer<typeof createVocabularySchema>;
export type ImportVocabularyValues = z.infer<typeof importVocabularySchema>;

export const emptyVocabularyItem: CreateVocabularyValues["items"][number] = {
  reading: "",
  titleZh: "",
  pinyin: "",
  titleEn: "",
  partsOfSpeech: "",
  audioUrl: "",
  order: 1,
};
