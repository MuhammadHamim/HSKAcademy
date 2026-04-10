import { z } from "zod";

export const readingBlockSchema = z.object({
  narrator: z.string().default(""),
  textZh: z.string().min(1, "Chinese text is required"),
  textPinyin: z.string().default(""),
  textEn: z.string().default(""),
  textAudio: z.string().default(""),
  order: z.coerce.number().int().min(0),
});

export const readingItemSchema = z.object({
  titleZh: z.string().min(1, "Chinese title is required"),
  titlePinyin: z.string().default(""),
  titleEn: z.string().default(""),
  listeningUrl: z.string().default(""),
  order: z.coerce.number().int().min(0),
  content: z.array(readingBlockSchema).min(1),
});

export const createReadingsSchema = z.object({
  items: z.array(readingItemSchema).min(1),
});

export type CreateReadingsValues = z.infer<typeof createReadingsSchema>;

export const emptyReadingItem: CreateReadingsValues["items"][number] = {
  titleZh: "",
  titlePinyin: "",
  titleEn: "",
  listeningUrl: "",
  order: 1,
  content: [
    {
      narrator: "",
      textZh: "",
      textPinyin: "",
      textEn: "",
      textAudio: "",
      order: 1,
    },
  ],
};
