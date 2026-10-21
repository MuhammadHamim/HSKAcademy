import { singleton, inject } from "tsyringe";
import { Request, Response } from "express";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post, Patch, Delete } from "@/lib/decorator/router.decorator.js";
import validateRequest from "@/lib/middlewares/validateRequest.js";
import AppError from "@/lib/errors/AppError.js";
import {
  requireAuth,
  requireContentManager,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import { sendEtagResponse } from "@/lib/utils/sendEtagResponse.js";
import {
  invalidatePublicContentCache,
  readThroughPublicContentCache,
} from "@/lib/publicContentCache.js";
import { LessonService } from "./lesson.service.js";
import { CreateLessonSchema, UpdateLessonSchema } from "./lesson.validation.js";
import { VocabularyService } from "@/app/modules/vocabulary/vocabulary.service.js";
import { ReadingService } from "@/app/modules/reading/reading.service.js";
import { GrammarService } from "@/app/modules/grammar/grammar.service.js";
import { ExerciseService } from "@/app/modules/exercise/exercise.service.js";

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
export class LessonController {
  constructor(
    @inject(LessonService) private readonly lessonService: LessonService,
    @inject(VocabularyService)
    private readonly vocabularyService: VocabularyService,
    @inject(ReadingService) private readonly readingService: ReadingService,
    @inject(GrammarService) private readonly grammarService: GrammarService,
    @inject(ExerciseService) private readonly exerciseService: ExerciseService,
  ) {}

  @Get("/lessons/:id")
  async getLesson(req: Request, res: Response) {
    const lessonId = String(req.params.id);
    const lesson = await readThroughPublicContentCache(
      `lesson:${lessonId}`,
      () => this.lessonService.getById(lessonId),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: lesson,
      lastModifiedAt: resolveLatestUpdatedAt(
        lesson as { updatedAt?: unknown } | null,
      ),
    });
  }

  @Get("/admin/lessons", [requireAuth, requireContentManager])
  async listLessons(req: Request, res: Response) {
    const result = await this.lessonService.listByQuery(
      req.query as Record<string, unknown>,
    );
    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Get("/lessons/:id/vocabulary")
  async getVocabulary(req: Request, res: Response) {
    const lessonId = String(req.params.id);
    const vocab = await readThroughPublicContentCache(
      `lesson:${lessonId}:vocabulary`,
      () => this.vocabularyService.listByLesson(lessonId),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: vocab,
      lastModifiedAt: resolveLatestUpdatedAt(
        vocab as Array<{ updatedAt?: unknown }>,
      ),
    });
  }

  @Get("/lessons/:id/readings")
  async getReadings(req: Request, res: Response) {
    const lessonId = String(req.params.id);
    const readings = await readThroughPublicContentCache(
      `lesson:${lessonId}:readings`,
      () => this.readingService.listByLesson(lessonId),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: readings,
      lastModifiedAt: resolveLatestUpdatedAt(
        readings as Array<{ updatedAt?: unknown }>,
      ),
    });
  }

  @Get("/lessons/:id/grammar")
  async getGrammar(req: Request, res: Response) {
    const lessonId = String(req.params.id);
    const grammar = await readThroughPublicContentCache(
      `lesson:${lessonId}:grammar`,
      () => this.grammarService.listByLesson(lessonId),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: grammar,
      lastModifiedAt: resolveLatestUpdatedAt(
        grammar as Array<{ updatedAt?: unknown }>,
      ),
    });
  }

  @Get("/lessons/:id/exercises")
  async getExercises(req: Request, res: Response) {
    const lessonId = String(req.params.id);
    const exercises = await readThroughPublicContentCache(
      `lesson:${lessonId}:exercises`,
      () => this.exerciseService.listByLesson(lessonId),
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: exercises,
      lastModifiedAt: resolveLatestUpdatedAt(
        exercises as Array<{ updatedAt?: unknown }>,
      ),
    });
  }

  @Get("/lessons/:id/characters")
  async getCharacters(req: Request, res: Response) {
    const lessonId = String(req.params.id);
    const payload = await readThroughPublicContentCache(
      `lesson:${lessonId}:characters`,
      async () => {
        // Extract unique characters from lesson vocabulary titleZh fields.
        const vocab =
          await this.vocabularyService.listCharacterSourceByLesson(lessonId);
        const chars = new Map<string, string>();
        const latestUpdatedAt = resolveLatestUpdatedAt(
          vocab as Array<{ updatedAt?: unknown }>,
        );
        for (const v of vocab) {
          for (const ch of v.titleZh) {
            if (!chars.has(ch)) chars.set(ch, v.pinyin);
          }
        }

        return {
          characters: Array.from(chars.entries()).map(([char, pinyin]) => ({
            char,
            pinyin,
          })),
          lastModifiedAt: latestUpdatedAt,
        };
      },
    );

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: payload.characters,
      lastModifiedAt: payload.lastModifiedAt,
    });
  }

  @Get("/courses/:slug/lessons/:order/bootstrap")
  async getLessonBootstrap(req: Request, res: Response) {
    const courseSlug = String(req.params.slug);
    const lessonOrder = Number(req.params.order);
    const includeRaw =
      typeof req.query.include === "string"
        ? req.query.include.trim().toLowerCase()
        : "all";
    const includeMode = includeRaw === "entry" ? "entry" : "all";
    const includeDeferredTabs = includeMode === "all";

    if (!Number.isFinite(lessonOrder) || lessonOrder < 1) {
      throw new AppError(400, "Lesson order must be a positive integer.");
    }

    const bootstrap = await readThroughPublicContentCache(
      `course:${courseSlug}:lesson:${lessonOrder}:bootstrap:${includeMode}`,
      async () => {
        const { CourseModel } =
          await import("@/app/modules/course/course.model.js");
        const { LessonModel } =
          await import("@/app/modules/lesson/lesson.model.js");

        const course = await CourseModel.findOne({ slug: courseSlug })
          .select({ __v: 0 })
          .lean()
          .exec();

        if (!course) {
          throw new AppError(404, `Course '${courseSlug}' not found`);
        }

        const [lessons, lesson] = await Promise.all([
          LessonModel.find({
            course: course._id,
            isPublished: true,
          })
            .select({ _id: 1, order: 1 })
            .sort({ order: 1 })
            .lean()
            .exec(),
          LessonModel.findOne({
            course: course._id,
            isPublished: true,
            order: lessonOrder,
          })
            .select({ __v: 0 })
            .lean()
            .exec(),
        ]);

        if (!lesson) {
          throw new AppError(404, `Lesson ${lessonOrder} not found`);
        }

        const [vocabulary, exercises] = await Promise.all([
          this.vocabularyService.listByLesson(String(lesson._id)),
          this.exerciseService.listByLesson(String(lesson._id)),
        ]);

        let readings:
          | Awaited<ReturnType<ReadingService["listByLesson"]>>
          | undefined;
        let grammar:
          | Awaited<ReturnType<GrammarService["listByLesson"]>>
          | undefined;

        if (includeDeferredTabs) {
          [readings, grammar] = await Promise.all([
            this.readingService.listByLesson(String(lesson._id)),
            this.grammarService.listByLesson(String(lesson._id)),
          ]);
        }

        const chars = new Map<string, string>();
        for (const vocabItem of vocabulary) {
          for (const ch of vocabItem.titleZh) {
            if (!chars.has(ch)) {
              chars.set(ch, vocabItem.pinyin);
            }
          }
        }

        const characters = Array.from(chars.entries()).map(
          ([char, pinyin]) => ({
            char,
            pinyin,
          }),
        );

        return {
          course,
          lessons,
          lesson,
          vocabulary,
          exercises,
          ...(includeDeferredTabs
            ? {
                readings,
                grammar,
              }
            : {}),
          characters,
        };
      },
    );

    const bootstrapLastModifiedAt = resolveLatestUpdatedAt([
      bootstrap.course as { updatedAt?: unknown },
      bootstrap.lesson as { updatedAt?: unknown },
      ...(bootstrap.vocabulary as Array<{ updatedAt?: unknown }>),
      ...(bootstrap.exercises as Array<{ updatedAt?: unknown }>),
      ...((bootstrap.readings as Array<{ updatedAt?: unknown }> | undefined) ??
        []),
      ...((bootstrap.grammar as Array<{ updatedAt?: unknown }> | undefined) ??
        []),
    ]);

    sendEtagResponse(req, res, {
      statusCode: 200,
      data: bootstrap,
      lastModifiedAt: bootstrapLastModifiedAt,
    });
  }

  // ─── Admin ────────────────────────────────────────────────────

  @Post("/admin/lessons", [
    requireAuth,
    requireContentManager,
    validateRequest(CreateLessonSchema),
  ])
  async createLesson(req: Request, res: Response) {
    const lesson = await this.lessonService.create(req.body);
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 201,
      message: "Lesson created",
      data: lesson,
    });
  }

  @Patch("/admin/lessons/:id", [
    requireAuth,
    requireContentManager,
    validateRequest(UpdateLessonSchema),
  ])
  async updateLesson(req: Request, res: Response) {
    const lesson = await this.lessonService.update(
      String(req.params.id),
      req.body,
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Lesson updated",
      data: lesson,
    });
  }

  @Patch("/admin/lessons/:id/publish", [requireAuth, requireContentManager])
  async togglePublish(req: Request, res: Response) {
    const lesson = await this.lessonService.togglePublish(
      String(req.params.id),
    );
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Publish status toggled",
      data: lesson,
    });
  }

  @Delete("/admin/lessons/:id", [requireAuth, requireContentManager])
  async deleteLesson(req: Request, res: Response) {
    await this.lessonService.delete(String(req.params.id));
    void invalidatePublicContentCache();

    sendResponse(res, {
      statusCode: 200,
      message: "Lesson deleted",
      data: null,
    });
  }
}
