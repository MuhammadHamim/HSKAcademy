import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { TtsAudioService } from "@/app/modules/media/tts-audio.service.js";
import { LessonRepository } from "./lesson.repository.js";
import { IUpdateLessonInput, ILessonDocument } from "./lesson.interface.js";

@injectable()
export class LessonService extends BaseService<
  ILessonDocument,
  LessonRepository
> {
  constructor(
    @inject(LessonRepository) repository: LessonRepository,
    @inject(TtsAudioService)
    private readonly ttsAudioService: TtsAudioService,
  ) {
    super(repository);
  }

  async listByQuery(query: Record<string, unknown>) {
    return new QueryBuilder(this.repository.getModel(), query)
      .filter(["course", "type", "isPublished"])
      .sort("order")
      .paginate()
      .lean()
      .execute();
  }

  async getById(id: string) {
    const lesson = await this.repository.findById(id);
    if (!lesson) throw new AppError(404, "Lesson not found");
    return lesson;
  }

  async getByOrder(courseId: string, order: number) {
    const lesson = await this.repository.findByOrder(courseId, order);
    if (!lesson) throw new AppError(404, `Lesson ${order} not found`);
    return lesson;
  }

  async togglePublish(id: string) {
    const lesson = await this.repository.findById(id);
    if (!lesson) throw new AppError(404, "Lesson not found");
    return this.repository.update(id, { isPublished: !lesson.isPublished });
  }

  async update(id: string, data: unknown) {
    return this.catchError(async () => {
      const existingLesson = await this.repository.findById(id);
      if (!existingLesson) {
        throw new AppError(404, "Lesson not found");
      }

      const updatePayload: IUpdateLessonInput =
        data && typeof data === "object"
          ? ({ ...(data as IUpdateLessonInput) } as IUpdateLessonInput)
          : {};

      const hasListeningAudioUrlUpdate = Object.prototype.hasOwnProperty.call(
        updatePayload,
        "listeningAudioUrl",
      );

      if (hasListeningAudioUrlUpdate) {
        const nextListeningAudioUrl =
          typeof updatePayload.listeningAudioUrl === "string"
            ? updatePayload.listeningAudioUrl.trim()
            : "";
        const currentListeningAudioUrl =
          existingLesson.listeningAudioUrl?.trim() ?? "";

        updatePayload.listeningAudioUrl = nextListeningAudioUrl;

        if (
          currentListeningAudioUrl &&
          currentListeningAudioUrl !== nextListeningAudioUrl
        ) {
          await this.ttsAudioService.deleteUploadedAudioByUrl(
            currentListeningAudioUrl,
          );
        }
      }

      const updatedLesson = await this.repository.update(
        id,
        updatePayload as Partial<ILessonDocument>,
      );

      if (!updatedLesson) {
        throw new AppError(404, "Lesson not found");
      }

      return updatedLesson;
    });
  }
}
