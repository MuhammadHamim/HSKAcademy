import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { mapWithConcurrency } from "@/lib/utils/asyncPool.js";
import { getErrorMessage } from "@/lib/utils/errorMessage.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
import { TtsAudioService } from "@/app/modules/media/tts-audio.service.js";
import { LessonAudioJobService } from "@/app/modules/media/lesson-audio-job.service.js";
import type {
  LessonAudioGenerationJob,
  LessonAudioGenerationResult,
  LessonAudioGenerationRunOptions,
} from "@/app/modules/media/lesson-audio.types.js";
import type {
  ICreateReadingInput,
  IReadingDocument,
} from "./reading.interface.js";
import { ReadingRepository } from "./reading.repository.js";

const LESSON_AUDIO_CONCURRENCY = 2;

type ReadingLessonAudioGenerationInput = {
  course: string;
  lesson?: string;
  voice?: string;
  forceRegenerate?: boolean;
};

type ReadingContentCandidate = {
  narrator?: string;
  textZh: string;
  textEn: string;
  textPinyin: string;
  textAudio?: string;
  order: number;
};

type ReadingAudioCandidate = {
  _id: Types.ObjectId;
  lesson: Types.ObjectId;
  order: number;
  content: ReadingContentCandidate[];
};

type ReadingAudioMutation = {
  candidateId: Types.ObjectId;
  lessonId: string;
  readingId: string;
  nextContent: ReadingContentCandidate[];
  changed: boolean;
};

type ReadingLineAudioTask = {
  mutation: ReadingAudioMutation;
  blockIndex: number;
  lineOrder: number;
  lineKey: string;
  text: string;
};

function normalizeChineseTextKey(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function toObjectId(id: string, field: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, `${field} must be a valid ObjectId.`);
  }

  return new Types.ObjectId(id);
}

@injectable()
export class ReadingService extends BaseService<
  IReadingDocument,
  ReadingRepository
> {
  constructor(
    @inject(ReadingRepository) repository: ReadingRepository,
    @inject(TtsAudioService)
    private readonly ttsAudioService: TtsAudioService,
    @inject(LessonAudioJobService)
    private readonly lessonAudioJobService: LessonAudioJobService,
  ) {
    super(repository);
  }

  private toTrimmedString(value: unknown) {
    return typeof value === "string" ? value.trim() : "";
  }

  private hasOwn(payload: Record<string, unknown>, key: string) {
    return Object.prototype.hasOwnProperty.call(payload, key);
  }

  private normalizeContentBlocks(
    content: unknown,
    fallbackContent: ReadingContentCandidate[] = [],
  ) {
    const rawContent = Array.isArray(content)
      ? content
      : (fallbackContent as unknown[]);

    return rawContent.map((block, index) => {
      const source =
        block && typeof block === "object" && !Array.isArray(block)
          ? (block as Record<string, unknown>)
          : {};

      const textZh = this.toTrimmedString(source.textZh);

      return {
        narrator: this.toTrimmedString(source.narrator),
        textZh,
        textEn: this.toTrimmedString(source.textEn),
        textPinyin: textZh ? toPinyinOrSelf(textZh) : "",
        textAudio: this.toTrimmedString(source.textAudio),
        order:
          typeof source.order === "number" && Number.isFinite(source.order)
            ? Math.trunc(source.order)
            : index,
      };
    });
  }

  startLessonAudioJob(payload: ReadingLessonAudioGenerationInput) {
    return this.lessonAudioJobService.startJob({
      scope: "reading-line",
      payload,
      runner: (jobPayload, options) =>
        this.generateLessonLineAudio(jobPayload, options),
    });
  }

  getLessonAudioJob(jobId: string): LessonAudioGenerationJob {
    return this.lessonAudioJobService.getJob(jobId, "reading-line");
  }

  retryFailedLessonAudioJob(jobId: string): LessonAudioGenerationJob {
    return this.lessonAudioJobService.retryFailed(jobId, "reading-line");
  }

  private buildReadingLineAudioPublicId(params: {
    lessonId: string;
    readingId: string;
    lineOrder: number;
  }): string {
    return `generated_lesson-${params.lessonId}_reading-${params.readingId}_line-${params.lineOrder}`;
  }

  async create(data: ICreateReadingInput) {
    try {
      const lessonId = data.lesson;
      if (!lessonId) {
        throw new AppError(400, "Lesson is required for reading creation.");
      }

      const duplicate = await this.repository.checkExists({
        lesson: lessonId,
        order: data.order,
      });

      if (duplicate) {
        throw new AppError(
          409,
          `Reading order ${data.order} already exists in this lesson. Use a unique order.`,
        );
      }

      const titleZh = this.toTrimmedString(data.titleZh);
      const content = this.normalizeContentBlocks(data.content);

      const createPayload = {
        ...data,
        titleZh,
        titleEn: this.toTrimmedString(data.titleEn),
        titlePinyin: titleZh ? toPinyinOrSelf(titleZh) : "",
        listeningUrl: this.toTrimmedString(data.listeningUrl),
        content,
        course: toObjectId(data.course, "course"),
        lesson: toObjectId(data.lesson, "lesson"),
      };

      return await this.repository.create(createPayload);
    } catch (error) {
      this.handleError(error);
    }
  }

  async update(id: string, data: unknown) {
    return this.catchError(async () => {
      const existingReading = await this.repository.findById(id);
      if (!existingReading) {
        throw new AppError(404, "Reading not found");
      }

      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      const hasTitleZhUpdate = this.hasOwn(payload, "titleZh");
      const hasTitlePinyinUpdate = this.hasOwn(payload, "titlePinyin");

      if (hasTitleZhUpdate) {
        payload.titleZh = this.toTrimmedString(payload.titleZh);
      }

      if (hasTitleZhUpdate || hasTitlePinyinUpdate) {
        const nextTitleZh = hasTitleZhUpdate
          ? this.toTrimmedString(payload.titleZh)
          : this.toTrimmedString(existingReading.titleZh);

        payload.titlePinyin = nextTitleZh ? toPinyinOrSelf(nextTitleZh) : "";
      }

      if (this.hasOwn(payload, "titleEn")) {
        payload.titleEn = this.toTrimmedString(payload.titleEn);
      }

      if (this.hasOwn(payload, "listeningUrl")) {
        payload.listeningUrl = this.toTrimmedString(payload.listeningUrl);
      }

      if (this.hasOwn(payload, "content")) {
        payload.content = this.normalizeContentBlocks(payload.content);
      }

      return super.update(id, payload);
    });
  }

  async listByLesson(lessonId: string) {
    return this.repository.findByLesson(lessonId);
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["lesson", "course"])
      .sort("order")
      .lean();

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }

  async generateLessonLineAudio(
    payload: ReadingLessonAudioGenerationInput,
    runOptions?: LessonAudioGenerationRunOptions,
  ) {
    return this.catchError(async (): Promise<LessonAudioGenerationResult> => {
      const courseId = toObjectId(payload.course, "course").toString();
      const lessonId = payload.lesson
        ? toObjectId(payload.lesson, "lesson").toString()
        : undefined;

      const retryFailureIds = (runOptions?.retryFailureIds ?? [])
        .map((id) => id.trim())
        .filter(Boolean);
      const retryFailureSet =
        retryFailureIds.length > 0 ? new Set(retryFailureIds) : null;

      const retryReadingIds = retryFailureIds
        .map((failureId) => {
          const [readingId] = failureId.split(":");
          return readingId?.trim() ?? "";
        })
        .filter((readingId) => Types.ObjectId.isValid(readingId));

      const retryReadingObjectIds = [...new Set(retryReadingIds)].map(
        (readingId) => new Types.ObjectId(readingId),
      );

      const model = this.repository.getModel();
      const query: {
        course: Types.ObjectId;
        lesson?: Types.ObjectId;
        _id?: { $in: Types.ObjectId[] };
      } = {
        course: new Types.ObjectId(courseId),
      };

      if (lessonId) {
        query.lesson = new Types.ObjectId(lessonId);
      }

      if (retryFailureSet) {
        query._id = { $in: retryReadingObjectIds };
      }

      const candidates = (await model
        .find(query)
        .select("_id lesson order content")
        .sort({ order: 1 })
        .lean()
        .exec()) as ReadingAudioCandidate[];

      const failures: LessonAudioGenerationResult["failures"] = [];
      const unresolvedRetryIds =
        retryFailureSet && retryFailureSet.size > 0
          ? new Set(retryFailureSet)
          : null;

      const candidateMutations: ReadingAudioMutation[] = candidates.map(
        (candidate) => ({
          candidateId: candidate._id,
          lessonId: candidate.lesson.toString(),
          readingId: candidate._id.toString(),
          nextContent: (candidate.content ?? []).map((block) => ({ ...block })),
          changed: false,
        }),
      );

      const lineTasks: ReadingLineAudioTask[] = [];
      for (const mutation of candidateMutations) {
        mutation.nextContent.forEach((block, blockIndex) => {
          const lineOrder = block.order;
          const lineKey = `${mutation.readingId}:${lineOrder}`;

          if (retryFailureSet && !retryFailureSet.has(lineKey)) {
            return;
          }

          lineTasks.push({
            mutation,
            blockIndex,
            lineOrder,
            lineKey,
            text: block.textZh?.trim() ?? "",
          });
        });
      }

      let totalLines = retryFailureSet
        ? retryFailureSet.size
        : lineTasks.length;
      let generated = 0;
      let reused = 0;
      let deduplicated = 0;
      let skipped = 0;
      let processed = 0;

      const reportProgress = () => {
        runOptions?.onProgress?.({
          total: totalLines,
          processed,
          generated,
          reused,
          deduplicated,
          updated: 0,
          skipped,
          failed: failures.length,
        });
      };

      reportProgress();

      const cloudResourceCache = new Map();
      const dedupAudioByText = new Map<string, string>();
      const updates: Array<{
        updateOne: {
          filter: { _id: Types.ObjectId };
          update: { $set: { content: ReadingContentCandidate[] } };
        };
      }> = [];

      await mapWithConcurrency(
        lineTasks,
        LESSON_AUDIO_CONCURRENCY,
        async (task) => {
          const { mutation, blockIndex, lineOrder, lineKey, text } = task;
          const targetBlock = mutation.nextContent[blockIndex];

          if (!targetBlock) {
            return;
          }

          unresolvedRetryIds?.delete(lineKey);

          if (!text) {
            skipped += 1;
            processed += 1;
            reportProgress();
            return;
          }

          const textKey = normalizeChineseTextKey(text);
          const dedupAudioUrl = dedupAudioByText.get(textKey);

          if (dedupAudioUrl) {
            deduplicated += 1;
            reused += 1;

            const currentUrl = targetBlock.textAudio?.trim() ?? "";
            if (dedupAudioUrl !== currentUrl) {
              targetBlock.textAudio = dedupAudioUrl;
              mutation.changed = true;
            }

            processed += 1;
            reportProgress();
            return;
          }

          const expectedPublicId = this.buildReadingLineAudioPublicId({
            lessonId: mutation.lessonId,
            readingId: mutation.readingId,
            lineOrder,
          });

          try {
            const ensured = await this.ttsAudioService.ensureAudioForText({
              text,
              existingAudioUrl: targetBlock.textAudio,
              expectedPublicId,
              forceRegenerate: Boolean(payload.forceRegenerate),
              source: "admin-batch-reading",
              purpose: `lesson-${mutation.lessonId}-reading-line-audio`,
              voice: payload.voice,
              tags: [
                "HSKAcademy",
                "audio",
                "tts",
                "reading",
                "reading-line",
                `lesson-${mutation.lessonId}`,
              ],
              cache: cloudResourceCache,
            });

            if (ensured.action === "generated") {
              generated += 1;
            } else {
              reused += 1;
            }

            const nextUrl = ensured.response.url.trim();
            const currentUrl = targetBlock.textAudio?.trim() ?? "";

            if (nextUrl) {
              dedupAudioByText.set(textKey, nextUrl);
            }

            if (nextUrl && nextUrl !== currentUrl) {
              targetBlock.textAudio = nextUrl;
              mutation.changed = true;
            }
          } catch (error) {
            const reason = getErrorMessage(error);
            failures.push({
              id: lineKey,
              reason,
            });
          } finally {
            processed += 1;
            reportProgress();
          }
        },
      );

      for (const mutation of candidateMutations) {
        if (!mutation.changed) {
          continue;
        }

        updates.push({
          updateOne: {
            filter: { _id: mutation.candidateId },
            update: {
              $set: {
                content: mutation.nextContent,
              },
            },
          },
        });
      }

      if (unresolvedRetryIds && unresolvedRetryIds.size > 0) {
        for (const retryId of unresolvedRetryIds) {
          failures.push({
            id: retryId,
            reason: lessonId
              ? "Reading line no longer exists in this lesson."
              : "Reading line no longer exists in this course.",
          });
        }

        processed += unresolvedRetryIds.size;
        reportProgress();
      }

      totalLines = Math.max(totalLines, processed);

      if (updates.length > 0) {
        await model.bulkWrite(updates, { ordered: false });
      }

      runOptions?.onProgress?.({
        total: totalLines,
        processed: totalLines,
        generated,
        reused,
        deduplicated,
        updated: updates.length,
        skipped,
        failed: failures.length,
      });

      return {
        scope: "reading-line",
        courseId,
        lessonId,
        total: totalLines,
        generated,
        reused,
        deduplicated,
        updated: updates.length,
        skipped,
        failed: failures.length,
        failures,
      };
    });
  }
}
