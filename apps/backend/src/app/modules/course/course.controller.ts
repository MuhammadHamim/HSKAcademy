import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch, Delete } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  requireAuth,
  requireContentManager,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { sendEtagResponse } from "@/lib/utils/sendEtagResponse.js";
import {
  buildPublicContentCacheQuery,
  invalidatePublicContentCache,
  readThroughPublicContentCache,
} from "@/lib/publicContentCache.js";
import { CourseService } from "./course.service.js";
import { CreateCourseSchema, UpdateCourseSchema } from "./course.validation.js";

const COURSE_LESSON_ALLOWED_FIELDS = new Set([
  "_id",
  "course",
  "slug",
  "type",
  "titleZh",
  "titleEn",
  "titlePinyin",
  "listeningAudioUrl",
  "listeningAudioUrls",
  "order",
  "isPublished",
  "createdAt",
  "updatedAt",
]);

function resolveCourseLessonSelectFields(query: Record<string, unknown>) {
  const fields = typeof query.fields === "string" ? query.fields.trim() : "";
  if (!fields) {
    return { __v: 0 };
  }

  const selected = fields
    .split(",")
    .map((field) => field.trim())
    .filter(
      (field) =>
        field.length > 0 &&
        /^[A-Za-z0-9_]+$/.test(field) &&
        COURSE_LESSON_ALLOWED_FIELDS.has(field),
    );

  if (selected.length === 0) {
    return { __v: 0 };
  }

  const unique = Array.from(new Set(selected));
  if (!unique.includes("order")) {
    unique.push("order");
  }
  if (!unique.includes("updatedAt")) {
    unique.push("updatedAt");
  }

  return unique.join(" ");
}

function resolveLatestUpdatedAt(
  items: Array<{ updatedAt?: unknown }> | { updatedAt?: unknown } | null,
): Date | undefined {
  const records = Array.isArray(items) ? items : items ? [items] : [];

  const latest = records.reduce<Date | null>((currentLatest, item) => {
    const rawUpdatedAt = item.updatedAt;
    if (!rawUpdatedAt) {
      return currentLatest;
    }

    const candidate = new Date(String(rawUpdatedAt));
    if (!Number.isFinite(candidate.getTime())) {
      return currentLatest;
    }

    if (!currentLatest || candidate > currentLatest) {
      return candidate;
    }

    return currentLatest;
  }, null);

  return latest ?? undefined;
}

@singleton()
@Controller("/api/v1")
export class CourseController {
  constructor(
    @inject(CourseService) private readonly courseService: CourseService,
  ) {}

  // ─── Public endpoints ────────────────────────────────────────

  @Get("/courses")
  async listCourses(req: Request, res: Response) {
    const query = req.query as Record<string, unknown>;
    const queryText = buildPublicContentCacheQuery(query);
    const cacheSegment = queryText ? `courses?${queryText}` : "courses";
    const result = await readThroughPublicContentCache(cacheSegment, () =>
      this.courseService.listCourses(query),
    );

    const latestUpdatedAt = resolveLatestUpdatedAt(
      result.data as Array<{ updatedAt?: unknown }>,
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
      lastModifiedAt: latestUpdatedAt,
    });
  }

  @Get("/courses/stream")
  async streamCourses(req: Request, res: Response) {
    const query = req.query as Record<string, unknown>;

    res.status(200);
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "private, no-store, max-age=0");

    let streamedCount = 0;

    await this.courseService.streamCourses(query, (course) => {
      streamedCount += 1;
      res.write(`${JSON.stringify(course)}\n`);
    });

    res.end(
      JSON.stringify({
        done: true,
        streamedCount,
      }) + "\n",
    );
  }

  @Get("/courses/:slug")
  async getCourseBySlug(req: Request, res: Response) {
    const slug = String(req.params.slug);
    const course = await readThroughPublicContentCache(`course:${slug}`, () =>
      this.courseService.getCourseBySlug(slug),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: course,
      lastModifiedAt: resolveLatestUpdatedAt(
        course as { updatedAt?: unknown } | null,
      ),
    });
  }

  @Get("/courses/:slug/lessons")
  async getLessons(req: Request, res: Response) {
    const slug = String(req.params.slug);
    const query = req.query as Record<string, unknown>;
    const queryText = buildPublicContentCacheQuery(query);
    const cacheSegment = queryText
      ? `course:${slug}:lessons?${queryText}`
      : `course:${slug}:lessons`;
    const selectFields = resolveCourseLessonSelectFields(query);

    const lessons = await readThroughPublicContentCache(
      cacheSegment,
      async () => {
        const { LessonModel } =
          await import("@/app/modules/lesson/lesson.model.js");
        const course = await this.courseService.getCourseBySlug(slug);

        return LessonModel.find({
          course: course._id,
          isPublished: true,
        })
          .select(selectFields)
          .sort({ order: 1 })
          .lean();
      },
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: lessons,
      lastModifiedAt: resolveLatestUpdatedAt(
        lessons as Array<{ updatedAt?: unknown }>,
      ),
    });
  }

  // ─── Admin endpoints ─────────────────────────────────────────

  @Post("/admin/courses", [
    requireAuth,
    requireContentManager,
    validateRequest(CreateCourseSchema),
  ])
  async createCourse(req: Request, res: Response) {
    const course = await this.courseService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 201,
      message: "Course created",
      data: course,
    });
  }

  @Patch("/admin/courses/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateCourseSchema),
  ])
  async updateCourse(req: Request, res: Response) {
    const course = await this.courseService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Course updated",
      data: course,
    });
  }

  @Patch("/admin/courses/:id/publish", [requireAuth, requireContentManager])
  async togglePublish(req: Request, res: Response) {
    const course = await this.courseService.togglePublish(
      String(req.params.id),
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Publish status toggled",
      data: course,
    });
  }

  @Delete("/admin/courses/:id", [requireAuth, requireContentManager])
  async deleteCourse(req: Request, res: Response) {
    await this.courseService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Course deleted",
      data: null,
    });
  }
}
