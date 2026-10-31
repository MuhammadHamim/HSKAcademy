import { z } from "zod";

export const StoryChapterBodySchema = z.object({
  story: z.string().min(1),
  chapterNumber: z.number().int().min(1),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().trim().optional(),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers and hyphens")
    .optional(),
  rawText: z.string().min(1),
  audioUrl: z.string().url().optional(),
  audioDurationMs: z.number().positive().optional(),
  publishStatus: z.enum(["draft", "published"]).default("draft"),
  readingTimeMinutes: z.number().positive().optional(),
});

export const CreateStoryChapterSchema = z.object({
  body: StoryChapterBodySchema,
});

export const UpdateStoryChapterSchema = z.object({
  body: StoryChapterBodySchema.partial().omit({ story: true }),
});

export const GenerateChapterAudioBodySchema = z.object({
  voice: z.string().optional(),
  rate: z.string().optional(),
  volume: z.string().optional(),
  pitch: z.string().optional(),
  forceRegenerate: z.boolean().optional(),
});

export const GenerateChapterAudioSchema = z.object({
  body: GenerateChapterAudioBodySchema,
  params: z.object({ id: z.string().min(1) }),
});

export const ChapterIdParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const StoryChaptersParamsSchema = z.object({
  params: z.object({ storyId: z.string().min(1) }),
});

export const StoryChapterByNumberParamsSchema = z.object({
  params: z.object({
    storyId: z.string().min(1),
    chapterNumber: z.coerce.number().int().min(1),
  }),
});
