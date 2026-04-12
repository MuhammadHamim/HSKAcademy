import { z } from "zod";

export const CreateLearnerSchema = z.object({
  body: z.object({
    email: z.string().email(),
    name: z.string().min(2),
    password: z.string().min(8),
  }),
});

export const UpdateLearnerSchema = z.object({
  body: z.object({
    email: z.string().email().optional(),
    name: z.string().min(2).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    password: z.string().min(8).optional(),
  }),
});

export const UpdateThemePreferenceSchema = z.object({
  body: z.object({
    theme: z.enum(["light", "dark", "system"]),
  }),
});
