import { z } from "zod";

const PASSWORD_PATTERN = /^[A-Za-z0-9]{8,15}$/;

export const CreateFirebaseAdminAccountSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    name: z.string().trim().min(2).max(120),
    password: z
      .string()
      .regex(
        PASSWORD_PATTERN,
        "Password must be 8-15 chars and contain only A-Z, a-z, 0-9.",
      ),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

export const UpdateFirebaseAdminAccountSchema = z.object({
  params: z.object({
    uid: z.string().trim().min(1),
  }),
  body: z
    .object({
      email: z.string().trim().email().optional(),
      name: z.string().trim().min(2).max(120).optional(),
      password: z
        .string()
        .regex(
          PASSWORD_PATTERN,
          "Password must be 8-15 chars and contain only A-Z, a-z, 0-9.",
        )
        .optional(),
      status: z.enum(["active", "inactive"]).optional(),
    })
    .refine(
      (payload) =>
        payload.email !== undefined ||
        payload.name !== undefined ||
        payload.password !== undefined ||
        payload.status !== undefined,
      {
        message: "At least one field is required.",
      },
    ),
});

export const CreateFirebaseLearnerAccountSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    name: z.string().trim().min(2).max(120),
    password: z.string().min(8).max(128),
  }),
});

export const DeleteFirebaseAdminAccountSchema = z.object({
  params: z.object({
    uid: z.string().trim().min(1),
  }),
});
