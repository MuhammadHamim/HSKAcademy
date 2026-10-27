import { z } from "zod";

const ContextSchema = z
  .object({
    deviceCategory: z
      .enum(["mobile", "tablet", "desktop", "unknown"])
      .optional(),
    clientType: z.enum(["app", "browser"]).optional(),
    routePath: z.string().trim().max(240).optional(),
    courseId: z.string().trim().max(120).optional(),
    courseSlug: z.string().trim().max(160).optional(),
    lessonId: z.string().trim().max(120).optional(),
    lessonOrder: z.number().int().min(1).optional(),
    lessonTitle: z.string().trim().max(240).optional(),
    section: z
      .enum([
        "vocabulary",
        "reading",
        "grammar",
        "characters",
        "flashcards",
        "exercises",
        "other",
      ])
      .optional(),
    sectionLabel: z.string().trim().max(120).optional(),
  })
  .optional();

const SessionParamsSchema = z.object({
  sessionId: z.string().trim().uuid(),
});

const SessionBodySchema = z.object({
  sessionId: z.string().trim().uuid(),
  context: ContextSchema,
  resume: z.boolean().optional(),
});

export const StartActivitySchema = z.object({ body: SessionBodySchema });
export const ActivitySessionParamsSchema = z.object({
  params: SessionParamsSchema,
});
export const ActivitySessionBodySchema = z.object({ body: SessionBodySchema });

export const AdminActivityQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    search: z.string().trim().max(160).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
  }),
});

export const AdminActivityUserParamsSchema = z.object({
  params: z.object({ userId: z.string().trim().min(1) }),
});
