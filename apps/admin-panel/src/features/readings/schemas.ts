import { z } from "zod";

export const readingBlockSchema = z.object({
  narrator: z.string().default(""),
  textZh: z.string().min(1, "Chinese text is required"),
  textEn: z.string().min(1, "English text is required"),
  textPinyin: z.string().min(1, "Pinyin text is required"),
  textAudio: z.string().default(""),
  order: z.coerce.number().int().min(0),
});

export const readingItemSchema = z.object({
  titleZh: z.string().min(1, "Chinese title is required"),
  titleEn: z.string().min(1, "English title is required"),
  titlePinyin: z.string().min(1, "Pinyin title is required"),
  listeningUrl: z.string().default(""),
  order: z.coerce.number().int().min(0),
  content: z.array(readingBlockSchema).min(1),
});

export const createReadingsSchema = z.object({
  items: z.array(readingItemSchema).min(1),
});

export const importReadingsSchema = z.object({
  dryRun: z.boolean().default(false),
  payloadText: z.string().min(2),
  payloadFile: z
    .custom<File | null>((value) => value === null || value instanceof File, {
      message: "Invalid file",
    })
    .nullable(),
});

export type CreateReadingsValues = z.infer<typeof createReadingsSchema>;
export type ImportReadingsValues = z.infer<typeof importReadingsSchema>;

export const emptyReadingItem: CreateReadingsValues["items"][number] = {
  titleZh: "",
  titleEn: "",
  titlePinyin: "",
  listeningUrl: "",
  order: 1,
  content: [
    {
      narrator: "",
      textZh: "",
      textEn: "",
      textPinyin: "",
      textAudio: "",
      order: 1,
    },
  ],
};
