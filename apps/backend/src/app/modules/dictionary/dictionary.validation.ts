import { z } from "zod";

const DictionarySearchTextSchema = z.string().trim().min(1).max(80);

export const DictionarySearchQuerySchema = z
  .object({
    q: DictionarySearchTextSchema.optional(),
    query: DictionarySearchTextSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    hskLevel: z.coerce.number().int().min(1).max(9).optional(),
  })
  .transform(({ q, query, limit, hskLevel }) => ({
    query: query ?? q ?? "",
    limit,
    hskLevel,
  }))
  .refine((payload) => payload.query.trim().length > 0, {
    message: "Either query or q is required",
    path: ["query"],
  });

export const DictionarySearchSchema = z.object({
  query: DictionarySearchQuerySchema,
});

const DictionaryPreloadBooleanSchema = z.preprocess((value) => {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }
    if (normalized === "false") {
      return false;
    }
  }

  return value;
}, z.boolean());

export const DictionaryPreloadQuerySchema = z.object({
  cursor: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(50).max(2000).default(1000),
  hskOnly: DictionaryPreloadBooleanSchema.default(false),
});

export const DictionaryPreloadSchema = z.object({
  query: DictionaryPreloadQuerySchema,
});
