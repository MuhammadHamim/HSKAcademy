import { z } from "zod";

export const DictionarySearchQuerySchema = z.object({
  query: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(25).default(12),
  hskLevel: z.coerce.number().int().min(1).max(9).optional(),
});

export const DictionarySearchSchema = z.object({
  query: DictionarySearchQuerySchema,
});
