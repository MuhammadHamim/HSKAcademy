import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch, Delete } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import {
  requireAuth,
  requireAdmin,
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

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Get("/courses/:slug")
  async getCourseBySlug(req: Request, res: Response) {
    const slug = String(req.params.slug);
    const course = await readThroughPublicContentCache(`course:${slug}`, () =>
      this.courseService.getCourseBySlug(slug),
    );

    sendEtagResponse(req, res, { statusCode: 200, data: course });
  }

  @Get("/courses/:slug/lessons")
  async getLessons(req: Request, res: Response) {
    const slug = String(req.params.slug);
    const lessons = await readThroughPublicContentCache(
      `course:${slug}:lessons`,
      async () => {
        const { LessonModel } =
          await import("@/app/modules/lesson/lesson.model.js");
        const course = await this.courseService.getCourseBySlug(slug);

        return LessonModel.find({
          course: course._id,
          isPublished: true,
        })
          .select({ __v: 0 })
          .sort({ order: 1 })
          .lean();
      },
    );

    sendEtagResponse(req, res, { statusCode: 200, data: lessons });
  }

  // ─── Admin endpoints ─────────────────────────────────────────

  @Post("/admin/courses", [
    requireAuth,
    requireAdmin,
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
    requireAdmin,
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

  @Patch("/admin/courses/:id/publish", [requireAuth, requireAdmin])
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

  @Delete("/admin/courses/:id", [requireAuth, requireAdmin])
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
