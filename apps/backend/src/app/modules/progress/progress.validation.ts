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

export const GetMyProgressQuerySchema = z.object({
  query: z.object({
    course: objectIdSchema.optional(),
  }),
});
