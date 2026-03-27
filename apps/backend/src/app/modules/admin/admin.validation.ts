import { z } from "zod";

export const CreateAdminSchema = z.object({
  body: z.object({
    email: z.string().email(),
    name: z.string().min(2),
    password: z.string().min(8),
    createdBy: z
      .object({
        source: z.enum(["admin", "script"]),
        adminId: z.string().optional(),
        name: z.string().optional(),
        email: z.string().email().optional(),
      })
      .optional(),
  }),
});

export const UpdateAdminSchema = z.object({
  body: z.object({
    email: z.string().email().optional(),
    name: z.string().min(2).optional(),
    status: z.enum(["active", "inactive"]).optional(),
    password: z.string().min(8).optional(),
  }),
});
