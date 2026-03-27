import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid lesson ID");

export const GetLessonCultureSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});
