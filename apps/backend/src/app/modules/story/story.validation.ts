import { z } from "zod";

const StoryBodySchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().optional(),
  hskLevel: z.number().int().min(1).max(9),
  genre: z.enum([
    "slice-of-life",
    "mystery",
    "romance",
    "sci-fi",
    "historical",
    "wuxia",
    "adventure",
    "horror",
    "comedy",
    "other",
  ]),
  coverImageUrl: z.string().url().optional(),
  coverImagePublicId: z.string().optional(),
  description: z.string().min(1),
  descriptionZh: z.string().optional(),
  publishStatus: z.enum(["draft", "published"]).default("draft"),
  tags: z.array(z.string()).default([]),
  isFeatured: z.boolean().default(false),
  difficultyNote: z.string().optional(),
  readingTimeMinutes: z.number().int().positive().optional(),
});

export const CreateStorySchema = z.object({ body: StoryBodySchema });
export const UpdateStorySchema = z.object({ body: StoryBodySchema.partial() });
