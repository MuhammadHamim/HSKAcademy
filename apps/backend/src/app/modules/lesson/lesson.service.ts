import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
import { TtsAudioService } from "@/app/modules/media/tts-audio.service.js";
import { LessonRepository } from "./lesson.repository.js";
import { IUpdateLessonInput, ILessonDocument } from "./lesson.interface.js";

const MAX_LISTENING_AUDIO_TRACKS = 5;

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

  private toTrimmedStringArray(value: unknown) {
    if (!Array.isArray(value)) {
      return [] as string[];
    }

    const seen = new Set<string>();
    const normalized: string[] = [];

    for (const candidate of value) {
      const trimmed = this.toTrimmedString(candidate);
      if (!trimmed || seen.has(trimmed)) {
        continue;
      }

      seen.add(trimmed);
      normalized.push(trimmed);

      if (normalized.length >= MAX_LISTENING_AUDIO_TRACKS) {
        break;
      }
    }

    return normalized;
  }

  private resolveListeningAudioTracks(lesson: {
    listeningAudioUrl?: unknown;
    listeningAudioUrls?: unknown;
  }) {
    const normalizedList = this.toTrimmedStringArray(lesson.listeningAudioUrls);
    if (normalizedList.length > 0) {
      return normalizedList;
    }

    const single = this.toTrimmedString(lesson.listeningAudioUrl);
    return single ? [single] : [];
  }

  private resolveNextListeningAudioTracks(payload: Record<string, unknown>) {
    const hasListUpdate = this.hasOwn(payload, "listeningAudioUrls");
    const hasSingleUpdate = this.hasOwn(payload, "listeningAudioUrl");

    if (!hasListUpdate && !hasSingleUpdate) {
      return undefined;
    }

    const nextList = hasListUpdate
      ? this.toTrimmedStringArray(payload.listeningAudioUrls)
      : [];
    const nextSingle = hasSingleUpdate
      ? this.toTrimmedString(payload.listeningAudioUrl)
      : "";

    if (nextList.length > 0) {
      return nextList;
    }

    return nextSingle ? [nextSingle] : [];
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

      const nextListeningAudioTracks =
        this.resolveNextListeningAudioTracks(payload);

      if (nextListeningAudioTracks) {
        payload.listeningAudioUrls = nextListeningAudioTracks;
        payload.listeningAudioUrl = nextListeningAudioTracks[0] ?? "";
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

      const nextListeningAudioTracks =
        this.resolveNextListeningAudioTracks(updatePayloadRecord);

      if (nextListeningAudioTracks) {
        const currentListeningAudioTracks =
          this.resolveListeningAudioTracks(existingLesson);

        updatePayload.listeningAudioUrls = nextListeningAudioTracks;
        updatePayload.listeningAudioUrl = nextListeningAudioTracks[0] ?? "";

        const nextTrackSet = new Set(nextListeningAudioTracks);
        const removedTracks = currentListeningAudioTracks.filter(
          (trackUrl) => !nextTrackSet.has(trackUrl),
        );

        for (const removedTrackUrl of removedTracks) {
          await this.ttsAudioService.deleteUploadedAudioByUrl(removedTrackUrl);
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
