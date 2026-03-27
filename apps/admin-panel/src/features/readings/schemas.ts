import { z } from "zod";

export const readingBlockSchema = z.object({
  narrator: z.string().default(""),
  textZh: z.string().min(1, "Chinese text is required"),
  textEn: z.string().default(""),
  textPinyin: z.string().default(""),
  textAudio: z.string().default(""),
  order: z.coerce.number().int().min(0),
});

export const readingItemSchema = z.object({
  titleZh: z.string().min(1, "Chinese title is required"),
  titleEn: z.string().default(""),
  titlePinyin: z.string().default(""),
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
