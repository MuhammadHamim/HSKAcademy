import { z } from "zod";

export const CreateFeedbackSchema = z.object({
  body: z.object({
    category: z.enum(["feature", "bug", "suggestion", "gratitude", "other"]),
    message: z.string().trim().min(8).max(2000),
    sourcePath: z.string().trim().min(1).max(180).optional(),
  }),
});

export const UpdateFeedbackStatusSchema = z.object({
  body: z.object({
    status: z.enum(["new", "reviewed", "resolved"]),
    adminNote: z.string().trim().max(1200).optional(),
  }),
});
