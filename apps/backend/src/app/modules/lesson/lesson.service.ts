import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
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

  private toTrimmedString(value: unknown) {
    return typeof value === "string" ? value.trim() : "";
  }

  private hasOwn(payload: Record<string, unknown>, key: string) {
    return Object.prototype.hasOwnProperty.call(payload, key);
  }

  async create(data: unknown) {
    return this.catchError(async () => {
      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      const titleZh = this.toTrimmedString(payload.titleZh);
      if (titleZh) {
        payload.titleZh = titleZh;
        payload.titlePinyin = toPinyinOrSelf(titleZh);
      }

      if (this.hasOwn(payload, "listeningAudioUrl")) {
        payload.listeningAudioUrl = this.toTrimmedString(
          payload.listeningAudioUrl,
        );
      }

      return super.create(payload);
    });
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

      const updatePayloadRecord = updatePayload as Record<string, unknown>;
      const hasTitleZhUpdate = this.hasOwn(updatePayloadRecord, "titleZh");
      const hasTitlePinyinUpdate = this.hasOwn(
        updatePayloadRecord,
        "titlePinyin",
      );

      if (hasTitleZhUpdate) {
        updatePayload.titleZh = this.toTrimmedString(updatePayload.titleZh);
      }

      if (hasTitleZhUpdate || hasTitlePinyinUpdate) {
        const nextTitleZh = hasTitleZhUpdate
          ? this.toTrimmedString(updatePayload.titleZh)
          : this.toTrimmedString(existingLesson.titleZh);

        updatePayload.titlePinyin = nextTitleZh
          ? toPinyinOrSelf(nextTitleZh)
          : "";
      }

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
