import { z } from "zod";

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID");

export const TrackLessonTabProgressSchema = z.object({
  body: z.object({
    course: objectIdSchema,
    lesson: objectIdSchema,
    tab: z.string().trim().min(1),
    completed: z.boolean().default(true),
  }),
});

export const TrackExerciseAttemptSchema = z.object({
  body: z.object({
    course: objectIdSchema,
    lesson: objectIdSchema,
    exercise: objectIdSchema,
    section: z.string().trim().min(1),
    correct: z.boolean(),
  }),
});

export const TrackExerciseAttemptBatchSchema = z.object({
  body: z.object({
    course: objectIdSchema,
    lesson: objectIdSchema,
    attempts: z
      .array(
        z.object({
          exercise: objectIdSchema,
          section: z.string().trim().min(1),
          attempts: z.number().int().min(1).max(50),
          correctAttempts: z.number().int().min(0).max(50),
          lastResult: z.boolean(),
          lastSubmittedAt: z.string().datetime().optional(),
        }),
      )
      .min(1)
      .max(100),
  }),
});

export const MarkLessonCompleteSchema = z.object({
  body: z.object({
    course: objectIdSchema,
    lesson: objectIdSchema,
    completed: z.boolean().default(true),
  }),
});

export const GetMyProgressQuerySchema = z.object({
  query: z.object({
    course: objectIdSchema.optional(),
  }),
});

export const GetMyProgressSummaryQuerySchema = z.object({
  query: z.object({
    course: objectIdSchema,
  }),
});

export const GetLessonProgressDetailQuerySchema = z.object({
  query: z.object({
    course: objectIdSchema,
    lesson: objectIdSchema,
  }),
});
