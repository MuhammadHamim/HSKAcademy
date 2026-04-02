import { injectable, inject } from "tsyringe";
import { Types } from "mongoose";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { mapWithConcurrency } from "@/lib/utils/asyncPool.js";
import { getErrorMessage } from "@/lib/utils/errorMessage.js";
import { TtsAudioService } from "@/app/modules/media/tts-audio.service.js";
import { LessonAudioJobService } from "@/app/modules/media/lesson-audio-job.service.js";
import type {
  LessonAudioGenerationJob,
  LessonAudioGenerationResult,
  LessonAudioGenerationRunOptions,
} from "@/app/modules/media/lesson-audio.types.js";
import type {
  ICreateVocabularyInput,
  IVocabularyDocument,
} from "./vocabulary.interface.js";
import { VocabularyRepository } from "./vocabulary.repository.js";

const LESSON_AUDIO_CONCURRENCY = 4;

type VocabularyLessonAudioGenerationInput = {
  course: string;
  lesson?: string;
  voice?: string;
  forceRegenerate?: boolean;
};

type VocabularyAudioCandidate = {
  _id: Types.ObjectId;
  lesson: Types.ObjectId;
  titleZh: string;
  audioUrl?: string;
  order: number;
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
export class VocabularyService extends BaseService<
  IVocabularyDocument,
  VocabularyRepository
> {
  constructor(
    @inject(VocabularyRepository) repository: VocabularyRepository,
    @inject(TtsAudioService)
    private readonly ttsAudioService: TtsAudioService,
    @inject(LessonAudioJobService)
    private readonly lessonAudioJobService: LessonAudioJobService,
  ) {
    super(repository);
  }

  startLessonAudioJob(payload: VocabularyLessonAudioGenerationInput) {
    return this.lessonAudioJobService.startJob({
      scope: "vocabulary",
      payload,
      runner: (jobPayload, options) =>
        this.generateLessonAudio(jobPayload, options),
    });
  }

  getLessonAudioJob(jobId: string): LessonAudioGenerationJob {
    return this.lessonAudioJobService.getJob(jobId, "vocabulary");
  }

  retryFailedLessonAudioJob(jobId: string): LessonAudioGenerationJob {
    return this.lessonAudioJobService.retryFailed(jobId, "vocabulary");
  }

  private buildVocabularyAudioPublicId(params: {
    lessonId: string;
    vocabularyId: string;
    order: number;
  }): string {
    return `generated_lesson-${params.lessonId}_vocabulary-${params.vocabularyId}_order-${params.order}`;
  }

  async create(data: ICreateVocabularyInput) {
    try {
      const lessonId = data.lesson;
      if (!lessonId) {
        throw new AppError(400, "Lesson is required for vocabulary creation.");
      }

      const titleZh = data.titleZh.trim();
      const duplicate = await this.repository.checkExists({
        lesson: lessonId,
        titleZh,
      });

      if (duplicate) {
        throw new AppError(
          409,
          `Vocabulary "${titleZh}" already exists in this lesson.`,
        );
      }

      const createPayload: Partial<IVocabularyDocument> = {
        titleZh,
        pinyin: data.pinyin,
        titleEn: data.titleEn,
        partsOfSpeech: data.partsOfSpeech,
        audioUrl: data.audioUrl,
        order: data.order,
        course: toObjectId(data.course, "course"),
        lesson: toObjectId(data.lesson, "lesson"),
        ...(data.reading
          ? { reading: toObjectId(data.reading, "reading") }
          : {}),
      };

      return await this.repository.create(createPayload);
    } catch (error) {
      this.handleError(error);
    }
  }

  async listByLesson(lessonId: string) {
    return this.repository.findByLesson(lessonId);
  }

  async listCharacterSourceByLesson(lessonId: string) {
    return this.repository.findCharacterSourceByLesson(lessonId);
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["lesson", "course", "reading"])
      .sort("order")
      .lean();

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }

  async generateLessonAudio(
    payload: VocabularyLessonAudioGenerationInput,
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

      const retryObjectIds = retryFailureIds
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));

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
        query._id = { $in: retryObjectIds };
      }

      const candidates = (await model
        .find(query)
        .select("_id lesson titleZh audioUrl order")
        .sort({ order: 1 })
        .lean()
        .exec()) as VocabularyAudioCandidate[];

      const failures: LessonAudioGenerationResult["failures"] = [];
      if (retryFailureSet) {
        const foundIds = new Set(
          candidates.map((candidate) => candidate._id.toString()),
        );
        for (const retryId of retryFailureSet) {
          if (!foundIds.has(retryId)) {
            failures.push({
              id: retryId,
              reason: lessonId
                ? "Vocabulary item no longer exists in this lesson."
                : "Vocabulary item no longer exists in this course.",
            });
          }
        }
      }

      let generated = 0;
      let reused = 0;
      let deduplicated = 0;
      let skipped = 0;
      let processed = failures.length;

      const total = candidates.length + failures.length;

      const reportProgress = () => {
        runOptions?.onProgress?.({
          total,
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
          update: { $set: { audioUrl: string } };
        };
      }> = [];

      await mapWithConcurrency(
        candidates,
        LESSON_AUDIO_CONCURRENCY,
        async (candidate) => {
          const text = candidate.titleZh?.trim() ?? "";
          const vocabularyId = candidate._id.toString();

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

            const currentUrl = candidate.audioUrl?.trim() ?? "";
            if (dedupAudioUrl !== currentUrl) {
              updates.push({
                updateOne: {
                  filter: { _id: candidate._id },
                  update: {
                    $set: {
                      audioUrl: dedupAudioUrl,
                    },
                  },
                },
              });
            }

            processed += 1;
            reportProgress();
            return;
          }

          const candidateLessonId = candidate.lesson.toString();

          const expectedPublicId = this.buildVocabularyAudioPublicId({
            lessonId: candidateLessonId,
            vocabularyId,
            order: candidate.order,
          });

          try {
            const ensured = await this.ttsAudioService.ensureAudioForText({
              text,
              existingAudioUrl: candidate.audioUrl,
              expectedPublicId,
              forceRegenerate: Boolean(payload.forceRegenerate),
              source: "admin-batch-vocabulary",
              purpose: `lesson-${candidateLessonId}-vocabulary-audio`,
              voice: payload.voice,
              tags: [
                "HSKAcademy",
                "audio",
                "tts",
                "vocabulary",
                `lesson-${candidateLessonId}`,
              ],
              cache: cloudResourceCache,
            });

            if (ensured.action === "generated") {
              generated += 1;
            } else {
              reused += 1;
            }

            const nextUrl = ensured.response.url.trim();
            const currentUrl = candidate.audioUrl?.trim() ?? "";

            if (nextUrl) {
              dedupAudioByText.set(textKey, nextUrl);
            }

            if (nextUrl && nextUrl !== currentUrl) {
              updates.push({
                updateOne: {
                  filter: { _id: candidate._id },
                  update: {
                    $set: {
                      audioUrl: nextUrl,
                    },
                  },
                },
              });
            }
          } catch (error) {
            const reason = getErrorMessage(error);
            failures.push({ id: vocabularyId, reason });
          } finally {
            processed += 1;
            reportProgress();
          }
        },
      );

      if (updates.length > 0) {
        await model.bulkWrite(updates, { ordered: false });
      }

      runOptions?.onProgress?.({
        total,
        processed: total,
        generated,
        reused,
        deduplicated,
        updated: updates.length,
        skipped,
        failed: failures.length,
      });

      return {
        scope: "vocabulary",
        courseId,
        lessonId,
        total,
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
