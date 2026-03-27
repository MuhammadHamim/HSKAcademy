import { singleton } from "tsyringe";
import { Request, Response } from "express";
import { z } from "zod";
import { Controller } from "@/lib/decorator/controller.decorator.js";
import { Get, Post } from "@/lib/decorator/router.decorator.js";
import {
  requireAuth,
  requireAdmin,
} from "@/lib/middlewares/auth.middleware.js";
import sendResponse from "@/lib/utils/sendResponse.js";
import AppError from "@/lib/errors/AppError.js";
import { CourseModel } from "@/app/modules/course/course.model.js";
import { LessonModel } from "@/app/modules/lesson/lesson.model.js";
import { VocabularyModel } from "@/app/modules/vocabulary/vocabulary.model.js";
import { ReadingModel } from "@/app/modules/reading/reading.model.js";
import { GrammarModel } from "@/app/modules/grammar/grammar.model.js";
import { ExerciseModel } from "@/app/modules/exercise/exercise.model.js";
import { VocabularyBodySchema } from "@/app/modules/vocabulary/vocabulary.validation.js";
import { ReadingBodySchema } from "@/app/modules/reading/reading.validation.js";
import { GrammarBodySchema } from "@/app/modules/grammar/grammar.validation.js";
import { ExerciseImportItemSchema } from "@/app/modules/exercise/exercise.validation.js";
import {
  IExportPayload,
  IExportQuery,
  IImportResult,
  ImportContentType,
} from "./import.interface.js";

// ─── JSON Import Schema ─────────────────────────────────────────

const ImportContentTypeSchema = z.enum([
  "vocabulary",
  "reading",
  "grammar",
  "exercises",
]);

const ImportBaseSchema = z.object({
  schemaVersion: z.literal(1),
  courseSlug: z.string(),
  lessonOrder: z.number().int().min(1),
  contentType: ImportContentTypeSchema,
  dryRun: z.boolean().default(false),
});

const ImportPayloadByTypeSchema: Record<
  ImportContentType,
  z.ZodType<{
    schemaVersion: 1;
    courseSlug: string;
    lessonOrder: number;
    contentType: ImportContentType;
    dryRun: boolean;
    items: Array<Record<string, unknown>>;
  }>
> = {
  vocabulary: ImportBaseSchema.extend({
    contentType: z.literal("vocabulary"),
    items: z.array(VocabularyBodySchema.omit({ course: true, lesson: true })),
  }),
  reading: ImportBaseSchema.extend({
    contentType: z.literal("reading"),
    items: z.array(ReadingBodySchema.omit({ course: true, lesson: true })),
  }),
  grammar: ImportBaseSchema.extend({
    contentType: z.literal("grammar"),
    items: z.array(GrammarBodySchema.omit({ course: true, lesson: true })),
  }),
  exercises: ImportBaseSchema.extend({
    contentType: z.literal("exercises"),
    items: z.array(ExerciseImportItemSchema),
  }),
};

const ExportQuerySchema = z.object({
  query: z.object({
    courseSlug: z.string().min(1),
    lessonOrder: z.coerce.number().int().min(1),
  }),
});

@singleton()
@Controller("/api/v1/admin/import")
export class ImportController {
  @Post("/:contentType", [requireAuth, requireAdmin])
  async importContent(req: Request, res: Response) {
    const contentTypeResult = ImportContentTypeSchema.safeParse(
      req.params.contentType,
    );
    if (!contentTypeResult.success) {
      throw new AppError(
        400,
        `Unsupported content type: ${req.params.contentType}`,
      );
    }

    const parser = ImportPayloadByTypeSchema[contentTypeResult.data];
    const parsed = parser.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        400,
        `Invalid import payload: ${parsed.error.message}`,
      );
    }

    const { courseSlug, lessonOrder, contentType, dryRun, items } = parsed.data;

    if (req.params.contentType !== contentType) {
      throw new AppError(
        400,
        "Path content type and payload content type must match",
      );
    }

    // Resolve course + lesson
    const course = await CourseModel.findOne({ slug: courseSlug });
    if (!course) throw new AppError(404, `Course '${courseSlug}' not found`);

    const lesson = await LessonModel.findOne({
      course: course._id,
      order: lessonOrder,
    });
    if (!lesson)
      throw new AppError(
        404,
        `Lesson ${lessonOrder} not found in course '${courseSlug}'`,
      );

    const errors: IImportResult["errors"] = [];

    if (dryRun) {
      sendResponse(res, {
        statusCode: 200,
        message: `[DRY RUN] Would import ${items.length} ${contentType} items`,
        data: { inserted: 0, updated: items.length, skipped: 0, errors },
      });
      return;
    }

    let inserted = 0;
    let updated = 0;

    for (let i = 0; i < items.length; i++) {
      try {
        const item = items[i] as Record<string, unknown>;
        const order = (item.order as number | undefined) ?? i + 1;
        const commonPayload = {
          ...item,
          course: course._id,
          lesson: lesson._id,
        };
        let result:
          | {
              upsertedCount?: number;
              modifiedCount?: number;
              matchedCount?: number;
            }
          | undefined;

        if (contentType === "vocabulary") {
          result = await VocabularyModel.updateOne(
            { course: course._id, lesson: lesson._id, order },
            { $set: { ...commonPayload, order } },
            { upsert: true },
          );
        } else if (contentType === "reading") {
          result = await ReadingModel.updateOne(
            { course: course._id, lesson: lesson._id, order },
            { $set: { ...commonPayload, order } },
            { upsert: true },
          );
        } else if (contentType === "grammar") {
          result = await GrammarModel.updateOne(
            { course: course._id, lesson: lesson._id, order },
            { $set: { ...commonPayload, order } },
            { upsert: true },
          );
        } else if (contentType === "exercises") {
          const exercisePayload = commonPayload as Record<string, unknown>;
          const exerciseType =
            typeof exercisePayload.type === "string"
              ? exercisePayload.type
              : undefined;
          const section =
            typeof exercisePayload.section === "string"
              ? exercisePayload.section
              : undefined;

          if (!exerciseType || !section) {
            throw new AppError(
              400,
              "Exercise items must include type and section",
            );
          }

          result = await ExerciseModel.updateOne(
            {
              course: course._id,
              lesson: lesson._id,
              type: exerciseType,
              section,
              order,
            },
            { $set: { ...commonPayload, order } },
            { upsert: true },
          );
        }

        if (result?.upsertedCount && result.upsertedCount > 0) {
          inserted += result.upsertedCount;
        } else {
          updated += 1;
        }
      } catch (err) {
        errors.push({
          index: i,
          message: err instanceof Error ? err.message : "Unknown error",
        });
      }
    }

    sendResponse(res, {
      statusCode: 200,
      message: `Import complete for ${contentType}`,
      data: {
        inserted,
        updated,
        skipped: 0,
        errors,
      } satisfies IImportResult,
    });
  }

  @Get("/:contentType", [requireAuth, requireAdmin])
  async exportContent(req: Request, res: Response) {
    const contentTypeResult = ImportContentTypeSchema.safeParse(
      req.params.contentType,
    );
    if (!contentTypeResult.success) {
      throw new AppError(
        400,
        `Unsupported content type: ${req.params.contentType}`,
      );
    }

    const parsedQuery = ExportQuerySchema.safeParse({ query: req.query });
    if (!parsedQuery.success) {
      throw new AppError(
        400,
        `Invalid export query: ${parsedQuery.error.message}`,
      );
    }

    const { courseSlug, lessonOrder } = parsedQuery.data.query as IExportQuery;

    const course = await CourseModel.findOne({ slug: courseSlug });
    if (!course) throw new AppError(404, `Course '${courseSlug}' not found`);

    const lesson = await LessonModel.findOne({
      course: course._id,
      order: lessonOrder,
    });
    if (!lesson)
      throw new AppError(
        404,
        `Lesson ${lessonOrder} not found in course '${courseSlug}'`,
      );

    let items: unknown[] = [];

    if (contentTypeResult.data === "vocabulary") {
      items = await VocabularyModel.find({
        course: course._id,
        lesson: lesson._id,
      })
        .sort({ order: 1 })
        .lean();
    } else if (contentTypeResult.data === "reading") {
      items = await ReadingModel.find({
        course: course._id,
        lesson: lesson._id,
      })
        .sort({ order: 1 })
        .lean();
    } else if (contentTypeResult.data === "grammar") {
      items = await GrammarModel.find({
        course: course._id,
        lesson: lesson._id,
      })
        .sort({ order: 1 })
        .lean();
    } else {
      items = await ExerciseModel.find({
        course: course._id,
        lesson: lesson._id,
      })
        .sort({ section: 1, order: 1 })
        .lean();
    }

    sendResponse(res, {
      statusCode: 200,
      data: {
        schemaVersion: 1,
        courseSlug,
        lessonOrder,
        contentType: contentTypeResult.data,
        items,
      } satisfies IExportPayload<unknown>,
    });
  }
}
