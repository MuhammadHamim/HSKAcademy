import { z } from "zod";

export const grammarExampleSchema = z.object({
  textZh: z.string().min(1),
  textPinyin: z.string().default(""),
  textEn: z.string().min(1),
  textAudio: z.string().default(""),
  order: z.coerce.number().int().min(0),
});

export const grammarItemSchema = z.object({
  reading: z.string().default(""),
  title: z.string().min(1),
  order: z.coerce.number().int().min(0),
  explanation: z.string().min(1),
  structure: z.string().min(1),
  examples: z.array(grammarExampleSchema).min(1),
});

export const createGrammarSchema = z.object({
  items: z.array(grammarItemSchema).min(1),
});

export const importGrammarSchema = z.object({
  dryRun: z.boolean().default(false),
  payloadText: z.string().min(2),
  payloadFile: z
    .custom<File | null>((value) => value === null || value instanceof File, {
      message: "Invalid file",
    })
    .nullable(),
});

export type CreateGrammarValues = z.infer<typeof createGrammarSchema>;
export type ImportGrammarValues = z.infer<typeof importGrammarSchema>;

export const emptyGrammarItem: CreateGrammarValues["items"][number] = {
  reading: "",
  title: "",
  order: 1,
  explanation: "",
  structure: "",
  examples: [
    {
      textZh: "",
      textPinyin: "",
      textEn: "",
      textAudio: "",
      order: 1,
    },
  ],
};
