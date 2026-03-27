import { z } from "zod";

export const LoginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(6),
    role: z.enum(["admin", "learner"]).optional(),
  }),
});

export const AdminLoginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(6),
  }),
});

export const LearnerLoginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(6),
  }),
});

export const RefreshSchema = z.object({
  cookies: z.object({ refreshToken: z.string() }).optional(),
});

export const RegisterSchema = z.object({
  body: z.object({
    email: z.string().email(),
    name: z.string().min(2),
    password: z.string().min(6),
    role: z.literal("learner").default("learner"),
  }),
});
