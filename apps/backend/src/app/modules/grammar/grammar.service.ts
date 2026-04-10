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
  ICreateGrammarInput,
  IGrammarDocument,
} from "./grammar.interface.js";
import { GrammarRepository } from "./grammar.repository.js";

const LESSON_AUDIO_CONCURRENCY = 4;

type GrammarLessonAudioGenerationInput = {
  course: string;
  lesson?: string;
  voice?: string;
  forceRegenerate?: boolean;
};

type GrammarExampleCandidate = {
  textZh: string;
  textEn: string;
  textPinyin: string;
  textAudio?: string;
  order: number;
};

type GrammarAudioCandidate = {
  _id: Types.ObjectId;
  lesson: Types.ObjectId;
  order: number;
  examples: GrammarExampleCandidate[];
};

type GrammarAudioMutation = {
  candidateId: Types.ObjectId;
  lessonId: string;
  grammarId: string;
  nextExamples: GrammarExampleCandidate[];
  changed: boolean;
};

type GrammarExampleAudioTask = {
  mutation: GrammarAudioMutation;
  exampleIndex: number;
  exampleOrder: number;
  exampleKey: string;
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
export class GrammarService extends BaseService<
  IGrammarDocument,
  GrammarRepository
> {
  constructor(
    @inject(GrammarRepository) repository: GrammarRepository,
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

  private normalizeExamples(
    examples: unknown,
    fallbackExamples: GrammarExampleCandidate[] = [],
  ) {
    const rawExamples = Array.isArray(examples)
      ? examples
      : (fallbackExamples as unknown[]);

    return rawExamples.map((example, index) => {
      const source =
        example && typeof example === "object" && !Array.isArray(example)
          ? (example as Record<string, unknown>)
          : {};

      const textZh = this.toTrimmedString(source.textZh);
      const generatedPinyin = textZh ? toPinyinOrSelf(textZh) : "";

      return {
        textZh,
        textEn: this.toTrimmedString(source.textEn),
        textPinyin: generatedPinyin,
        textAudio: this.toTrimmedString(source.textAudio),
        order:
          typeof source.order === "number" && Number.isFinite(source.order)
            ? Math.trunc(source.order)
            : index,
      };
    });
  }

  startLessonAudioJob(payload: GrammarLessonAudioGenerationInput) {
    return this.lessonAudioJobService.startJob({
      scope: "grammar-example",
      payload,
      runner: (jobPayload, options) =>
        this.generateLessonExampleAudio(jobPayload, options),
    });
  }

  getLessonAudioJob(jobId: string): LessonAudioGenerationJob {
    return this.lessonAudioJobService.getJob(jobId, "grammar-example");
  }

  retryFailedLessonAudioJob(jobId: string): LessonAudioGenerationJob {
    return this.lessonAudioJobService.retryFailed(jobId, "grammar-example");
  }

  private buildGrammarExampleAudioPublicId(params: {
    lessonId: string;
    grammarId: string;
    exampleOrder: number;
  }): string {
    return `generated_lesson-${params.lessonId}_grammar-${params.grammarId}_example-${params.exampleOrder}`;
  }

  async create(data: ICreateGrammarInput) {
    try {
      const lessonId = data.lesson;
      if (!lessonId) {
        throw new AppError(400, "Lesson is required for grammar creation.");
      }

      const structure = data.structure.trim();
      const examples = this.normalizeExamples(data.examples);
      const duplicate = await this.repository.checkExists({
        lesson: lessonId,
        structure,
      });

      if (duplicate) {
        throw new AppError(
          409,
          `Grammar structure "${structure}" already exists in this lesson.`,
        );
      }

      const createPayload: Partial<IGrammarDocument> = {
        title: this.toTrimmedString(data.title),
        order: data.order,
        explanation: this.toTrimmedString(data.explanation),
        structure,
        examples,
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

  async update(id: string, data: unknown) {
    return this.catchError(async () => {
      const existingGrammar = await this.repository.findById(id);
      if (!existingGrammar) {
        throw new AppError(404, "Grammar not found");
      }

      const payload =
        data && typeof data === "object"
          ? ({ ...(data as Record<string, unknown>) } as Record<
              string,
              unknown
            >)
          : {};

      if (this.hasOwn(payload, "title")) {
        payload.title = this.toTrimmedString(payload.title);
      }

      if (this.hasOwn(payload, "explanation")) {
        payload.explanation = this.toTrimmedString(payload.explanation);
      }

      if (this.hasOwn(payload, "structure")) {
        payload.structure = this.toTrimmedString(payload.structure);
      }

      if (this.hasOwn(payload, "examples")) {
        payload.examples = this.normalizeExamples(payload.examples);
      }

      return super.update(id, payload);
    });
  }

  async listByLesson(lessonId: string) {
    return this.repository.findByLesson(lessonId);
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

  async generateLessonExampleAudio(
    payload: GrammarLessonAudioGenerationInput,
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

      const retryGrammarIds = retryFailureIds
        .map((failureId) => {
          const [grammarId] = failureId.split(":");
          return grammarId?.trim() ?? "";
        })
        .filter((grammarId) => Types.ObjectId.isValid(grammarId));

      const retryGrammarObjectIds = [...new Set(retryGrammarIds)].map(
        (grammarId) => new Types.ObjectId(grammarId),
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
        query._id = { $in: retryGrammarObjectIds };
      }

      const candidates = (await model
        .find(query)
        .select("_id lesson order examples")
        .sort({ order: 1 })
        .lean()
        .exec()) as GrammarAudioCandidate[];

      const failures: LessonAudioGenerationResult["failures"] = [];
      const unresolvedRetryIds =
        retryFailureSet && retryFailureSet.size > 0
          ? new Set(retryFailureSet)
          : null;

      const candidateMutations: GrammarAudioMutation[] = candidates.map(
        (candidate) => ({
          candidateId: candidate._id,
          lessonId: candidate.lesson.toString(),
          grammarId: candidate._id.toString(),
          nextExamples: (candidate.examples ?? []).map((example) => ({
            ...example,
          })),
          changed: false,
        }),
      );

      const exampleTasks: GrammarExampleAudioTask[] = [];
      for (const mutation of candidateMutations) {
        mutation.nextExamples.forEach((example, exampleIndex) => {
          const exampleOrder = example.order;
          const exampleKey = `${mutation.grammarId}:${exampleOrder}`;

          if (retryFailureSet && !retryFailureSet.has(exampleKey)) {
            return;
          }

          exampleTasks.push({
            mutation,
            exampleIndex,
            exampleOrder,
            exampleKey,
            text: example.textZh?.trim() ?? "",
          });
        });
      }

      let totalExamples = retryFailureSet
        ? retryFailureSet.size
        : exampleTasks.length;
      let generated = 0;
      let reused = 0;
      let deduplicated = 0;
      let skipped = 0;
      let processed = 0;

      const reportProgress = () => {
        runOptions?.onProgress?.({
          total: totalExamples,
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
          update: { $set: { examples: GrammarExampleCandidate[] } };
        };
      }> = [];

      await mapWithConcurrency(
        exampleTasks,
        LESSON_AUDIO_CONCURRENCY,
        async (task) => {
          const { mutation, exampleIndex, exampleOrder, exampleKey, text } =
            task;
          const targetExample = mutation.nextExamples[exampleIndex];

          if (!targetExample) {
            return;
          }

          unresolvedRetryIds?.delete(exampleKey);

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

            const currentUrl = targetExample.textAudio?.trim() ?? "";
            if (dedupAudioUrl !== currentUrl) {
              targetExample.textAudio = dedupAudioUrl;
              mutation.changed = true;
            }

            processed += 1;
            reportProgress();
            return;
          }

          const expectedPublicId = this.buildGrammarExampleAudioPublicId({
            lessonId: mutation.lessonId,
            grammarId: mutation.grammarId,
            exampleOrder,
          });

          try {
            const ensured = await this.ttsAudioService.ensureAudioForText({
              text,
              existingAudioUrl: targetExample.textAudio,
              expectedPublicId,
              forceRegenerate: Boolean(payload.forceRegenerate),
              source: "admin-batch-grammar",
              purpose: `lesson-${mutation.lessonId}-grammar-example-audio`,
              voice: payload.voice,
              tags: [
                "HSKAcademy",
                "audio",
                "tts",
                "grammar",
                "grammar-example",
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
            const currentUrl = targetExample.textAudio?.trim() ?? "";

            if (nextUrl) {
              dedupAudioByText.set(textKey, nextUrl);
            }

            if (nextUrl && nextUrl !== currentUrl) {
              targetExample.textAudio = nextUrl;
              mutation.changed = true;
            }
          } catch (error) {
            const reason = getErrorMessage(error);
            failures.push({
              id: exampleKey,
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
                examples: mutation.nextExamples,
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
              ? "Grammar example no longer exists in this lesson."
              : "Grammar example no longer exists in this course.",
          });
        }

        processed += unresolvedRetryIds.size;
        reportProgress();
      }

      totalExamples = Math.max(totalExamples, processed);

      if (updates.length > 0) {
        await model.bulkWrite(updates, { ordered: false });
      }

      runOptions?.onProgress?.({
        total: totalExamples,
        processed: totalExamples,
        generated,
        reused,
        deduplicated,
        updated: updates.length,
        skipped,
        failed: failures.length,
      });

      return {
        scope: "grammar-example",
        courseId,
        lessonId,
        total: totalExamples,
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
