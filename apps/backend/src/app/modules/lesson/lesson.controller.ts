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
import { LessonService } from "./lesson.service.js";
import { CreateLessonSchema, UpdateLessonSchema } from "./lesson.validation.js";
import { VocabularyService } from "@/app/modules/vocabulary/vocabulary.service.js";
import { ReadingService } from "@/app/modules/reading/reading.service.js";
import { GrammarService } from "@/app/modules/grammar/grammar.service.js";
import { ExerciseService } from "@/app/modules/exercise/exercise.service.js";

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
    const lesson = await this.lessonService.getById(String(req.params.id));
    sendResponse(res, { statusCode: 200, data: lesson });
  }

  @Get("/admin/lessons", [requireAuth, requireAdmin])
  async listLessons(req: Request, res: Response) {
    const result = await this.lessonService.listByQuery(req.query as Record<string, unknown>);
    sendResponse(res, {
      statusCode: 200,
      data: result.data,
      meta: result.meta,
    });
  }

  @Get("/lessons/:id/vocabulary")
  async getVocabulary(req: Request, res: Response) {
    const vocab = await this.vocabularyService.listByLesson(String(req.params.id));
    sendResponse(res, { statusCode: 200, data: vocab });
  }

  @Get("/lessons/:id/readings")
  async getReadings(req: Request, res: Response) {
    const readings = await this.readingService.listByLesson(String(req.params.id));
    sendResponse(res, { statusCode: 200, data: readings });
  }

  @Get("/lessons/:id/grammar")
  async getGrammar(req: Request, res: Response) {
    const grammar = await this.grammarService.listByLesson(String(req.params.id));
    sendResponse(res, { statusCode: 200, data: grammar });
  }

  @Get("/lessons/:id/exercises")
  async getExercises(req: Request, res: Response) {
    const exercises = await this.exerciseService.listByLesson(String(req.params.id));
    sendResponse(res, { statusCode: 200, data: exercises });
  }

  @Get("/lessons/:id/characters")
  async getCharacters(req: Request, res: Response) {
    // Extract unique characters from lesson vocabulary titleZh fields
    const vocab = await this.vocabularyService.listByLesson(String(req.params.id));
    const chars = new Map<string, string>();
    for (const v of vocab) {
      for (const ch of v.titleZh) {
        if (!chars.has(ch)) chars.set(ch, v.pinyin);
      }
    }
    sendResponse(res, {
      statusCode: 200,
      data: Array.from(chars.entries()).map(([char, pinyin]) => ({
        char,
        pinyin,
      })),
    });
  }

  // ─── Admin ────────────────────────────────────────────────────

  @Post("/admin/lessons", [
    requireAuth,
    requireAdmin,
    validateRequest(CreateLessonSchema),
  ])
  async createLesson(req: Request, res: Response) {
    const lesson = await this.lessonService.create(req.body);
    sendResponse(res, {
      statusCode: 201,
      message: "Lesson created",
      data: lesson,
    });
  }

  @Patch("/admin/lessons/:id", [
    requireAuth,
    requireAdmin,
    validateRequest(UpdateLessonSchema),
  ])
  async updateLesson(req: Request, res: Response) {
    const lesson = await this.lessonService.update(String(req.params.id), req.body);
    sendResponse(res, {
      statusCode: 200,
      message: "Lesson updated",
      data: lesson,
    });
  }

  @Patch("/admin/lessons/:id/publish", [requireAuth, requireAdmin])
  async togglePublish(req: Request, res: Response) {
    const lesson = await this.lessonService.togglePublish(String(req.params.id));
    sendResponse(res, {
      statusCode: 200,
      message: "Publish status toggled",
      data: lesson,
    });
  }

  @Delete("/admin/lessons/:id", [requireAuth, requireAdmin])
  async deleteLesson(req: Request, res: Response) {
    await this.lessonService.delete(String(req.params.id));
    sendResponse(res, {
      statusCode: 200,
      message: "Lesson deleted",
      data: null,
    });
  }
}
