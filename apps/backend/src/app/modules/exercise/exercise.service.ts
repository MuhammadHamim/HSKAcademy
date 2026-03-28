import { injectable, inject } from "tsyringe";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { IExerciseDocument } from "./exercise.interface.js";
import { ExerciseRepository } from "./exercise.repository.js";
import { EXERCISE_TYPE_LABELS } from "./exercise.constant.js";

@injectable()
export class ExerciseService extends BaseService<
  IExerciseDocument,
  ExerciseRepository
> {
  constructor(@inject(ExerciseRepository) repository: ExerciseRepository) {
    super(repository);
  }

  private toRecord(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {};
    }

    return value as Record<string, unknown>;
  }

  private toNonEmptyString(value: unknown) {
    if (typeof value !== "string") {
      return "";
    }

    return value.trim();
  }

  private resolvePayloadAudioUrl(source: Record<string, unknown>) {
    return (
      this.toNonEmptyString(source.audio) ||
      this.toNonEmptyString(source.audioUrl)
    );
  }

  private toFirstQuestionRecord(
    source: unknown,
  ): Record<string, unknown> | null {
    if (!Array.isArray(source)) {
      return null;
    }

    for (const question of source) {
      if (
        question &&
        typeof question === "object" &&
        !Array.isArray(question)
      ) {
        return question as Record<string, unknown>;
      }
    }

    return null;
  }

  private normalizeExampleByQuestionShape(
    firstQuestion: Record<string, unknown> | null,
    sourceExample: unknown,
  ) {
    if (!firstQuestion) {
      return undefined;
    }

    const exampleRecord = this.toRecord(sourceExample);
    const normalizedExample: Record<string, unknown> = {};

    for (const key of Object.keys(firstQuestion)) {
      if (key === "order") {
        const orderValue = exampleRecord.order;
        normalizedExample.order =
          typeof orderValue === "number" && Number.isFinite(orderValue)
            ? Math.trunc(orderValue)
            : 0;
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(exampleRecord, key)) {
        normalizedExample[key] = exampleRecord[key];
      } else {
        normalizedExample[key] = firstQuestion[key];
      }
    }

    if (
      Array.isArray(exampleRecord.options) &&
      !Object.prototype.hasOwnProperty.call(normalizedExample, "options")
    ) {
      normalizedExample.options = exampleRecord.options;
    }

    return normalizedExample;
  }

  private normalizeInputPayload(
    data: unknown,
    existing?: IExerciseDocument,
  ): Record<string, unknown> {
    const payload = this.toRecord(data);
    const normalizedPayload: Record<string, unknown> = {
      ...payload,
    };

    const normalizedAudio = this.resolvePayloadAudioUrl(payload);
    if (normalizedAudio) {
      normalizedPayload.audio = normalizedAudio;
    }

    const hasQuestionsInPayload = Object.prototype.hasOwnProperty.call(
      payload,
      "questions",
    );
    const questionsSource = hasQuestionsInPayload
      ? payload.questions
      : existing?.questions;
    const firstQuestion = this.toFirstQuestionRecord(questionsSource);

    if (!firstQuestion) {
      return normalizedPayload;
    }

    const hasExampleInPayload = Object.prototype.hasOwnProperty.call(
      payload,
      "example",
    );
    const sourceExample = hasExampleInPayload
      ? payload.example
      : hasQuestionsInPayload
        ? (existing?.example ?? firstQuestion)
        : undefined;

    if (sourceExample === undefined) {
      return normalizedPayload;
    }

    const normalizedExample = this.normalizeExampleByQuestionShape(
      firstQuestion,
      sourceExample,
    );

    if (normalizedExample) {
      normalizedPayload.example = normalizedExample;
    }

    return normalizedPayload;
  }

  private deriveMissingPictureChoiceAnswer(
    questions: Array<Record<string, unknown>>,
  ) {
    const answerChoices = ["A", "B", "C", "D", "E", "F"] as const;
    const usedAnswers = new Set(
      questions
        .map((question) =>
          typeof question.answer === "string"
            ? question.answer.trim().toUpperCase()
            : "",
        )
        .filter((answer): answer is string => answer.length > 0),
    );

    return answerChoices.find((choice) => !usedAnswers.has(choice));
  }

  private toLegacyQuestionOptions(source: unknown) {
    if (!Array.isArray(source)) {
      return [] as Array<Record<string, unknown>>;
    }

    const options: Array<Record<string, unknown>> = [];

    source.forEach((item, index) => {
      if (typeof item === "string") {
        const label = item.trim();
        if (!label) {
          return;
        }

        options.push({
          order: String.fromCharCode(65 + index),
          zh: label,
          en: label,
          pinyin: "",
        });
        return;
      }

      const record = this.toRecord(item);
      const fallbackOrder = String.fromCharCode(65 + index);
      const order = String(record.order ?? record.id ?? fallbackOrder)
        .trim()
        .toUpperCase();
      const zh = String(record.zh ?? record.text ?? record.en ?? "").trim();
      const en = String(record.en ?? record.text ?? record.zh ?? "").trim();
      const pinyin = String(record.pinyin ?? "").trim();

      if (!order || !zh) {
        return;
      }

      options.push({
        order,
        zh,
        en: en || zh,
        pinyin,
      });
    });

    return options;
  }

  private resolveAnswerOrder(
    rawAnswer: string,
    options: Array<Record<string, unknown>>,
  ) {
    const trimmedAnswer = rawAnswer.trim();
    if (!trimmedAnswer) {
      return "";
    }

    const parsedOrder = trimmedAnswer.match(/\b([A-F])\b/i)?.[1]?.toUpperCase();
    if (parsedOrder) {
      return parsedOrder;
    }

    const matched = options.find((option) => {
      const zh = String(option.zh ?? "").trim();
      const en = String(option.en ?? "").trim();
      return trimmedAnswer === zh || trimmedAnswer === en;
    });

    if (!matched) {
      return "";
    }

    return String(matched.order ?? "")
      .trim()
      .toUpperCase();
  }

  private buildLegacyExampleFallback(
    type: string,
    result: Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    if (type === "choose-right-answers") {
      const question = String(result.question ?? "").trim();
      const questionPinyin = String(result.questionPinyin ?? "").trim();
      const passageZh = String(result.passageZh ?? "").trim();
      const passageEn = String(result.passageEn ?? "").trim();
      const passagePinyin = String(result.passagePinyin ?? "").trim();
      const options = this.toLegacyQuestionOptions(result.options);
      const answer = String(result.correctOptionId ?? "").trim();

      if (!question && !passageZh && !passageEn && options.length === 0) {
        return undefined;
      }

      return {
        passageZh,
        passageEn,
        passagePinyin,
        zh: question || passageZh || passageEn,
        en: question || passageEn || passageZh,
        pinyin: questionPinyin,
        order: 0,
        options,
        answer: answer || String(options[0]?.order ?? ""),
      };
    }

    if (
      type === "listen-decide-true-false-sentence" ||
      type === "read-decide-true-false-sentence"
    ) {
      const statement = String(result.statement ?? "").trim();
      const sentenceZh = String(result.sentenceZh ?? "").trim();
      const sentenceEn = String(result.sentenceEn ?? "").trim();
      const sentencePinyin = String(result.sentencePinyin ?? "").trim();
      const answer = Boolean(result.isTrue);

      if (!statement && !sentenceZh && !sentenceEn) {
        return undefined;
      }

      return {
        sentenceZh,
        sentenceEn,
        sentencePinyin,
        zh: statement || sentenceZh || sentenceEn,
        en: statement || sentenceEn || sentenceZh,
        order: 0,
        answer,
      };
    }

    if (type === "fill-the-blanks") {
      const sentence = String(result.sentence ?? "").trim();
      const options = this.toLegacyQuestionOptions(result.options);
      const answerSource = String(result.correctAnswer ?? "").trim();
      const answer =
        this.resolveAnswerOrder(answerSource, options) ||
        String(options[0]?.order ?? "");

      if (!sentence && options.length === 0) {
        return undefined;
      }

      return {
        zh: sentence || String(options[0]?.zh ?? ""),
        en: sentence || String(options[0]?.en ?? ""),
        pinyin: "",
        order: 0,
        options,
        answer,
      };
    }

    if (type === "match-sentences") {
      const pairRecords = Array.isArray(result.pairs)
        ? (result.pairs as unknown[])
            .map((pair) => this.toRecord(pair))
            .filter((pair) =>
              Boolean(
                String(pair.left ?? "").trim() ||
                String(pair.right ?? "").trim(),
              ),
            )
        : [];

      const options = this.toLegacyQuestionOptions(result.options);
      if (options.length === 0) {
        const uniqueRightValues = Array.from(
          new Set(
            pairRecords
              .map((pair) => String(pair.right ?? "").trim())
              .filter((value) => value.length > 0),
          ),
        );

        uniqueRightValues.slice(0, 6).forEach((right, index) => {
          options.push({
            order: String.fromCharCode(65 + index),
            zh: right,
            en: right,
            pinyin: "",
          });
        });
      }

      const firstPair = pairRecords[0];
      const firstLeft = String(firstPair?.left ?? "").trim();
      const firstRight = String(firstPair?.right ?? "").trim();
      const answer =
        this.resolveAnswerOrder(firstRight, options) ||
        String(options[0]?.order ?? "");

      if (!firstLeft && options.length === 0) {
        return undefined;
      }

      return {
        zh: firstLeft || String(options[0]?.zh ?? ""),
        en: firstLeft || String(options[0]?.en ?? ""),
        pinyin: "",
        order: 0,
        options,
        answer,
      };
    }

    return undefined;
  }

  private toIdString(value: unknown) {
    if (typeof value === "string") {
      return value;
    }

    if (value && typeof value === "object" && "toString" in value) {
      return String(value);
    }

    return "";
  }

  private toPositiveOrder(value: unknown): number | null {
    if (typeof value === "number" && Number.isFinite(value)) {
      const normalized = Math.trunc(value);
      return normalized >= 1 ? normalized : null;
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return null;
    }

    const normalized = Math.trunc(parsed);
    return normalized >= 1 ? normalized : null;
  }

  private async getNextLessonOrder(lessonId: string) {
    const last = await this.repository
      .getModel()
      .findOne({ lesson: lessonId })
      .sort({ order: -1 })
      .select({ order: 1 })
      .lean();

    const lastOrder = this.toPositiveOrder(last?.order);
    return (lastOrder ?? 0) + 1;
  }

  private async ensureUniqueLessonOrder(
    lessonId: string,
    order: number,
    excludeId?: string,
  ) {
    const where: Record<string, unknown> = {
      lesson: lessonId,
      order,
    };

    if (excludeId) {
      where._id = { $ne: excludeId };
    }

    const conflict = await this.repository
      .getModel()
      .findOne(where)
      .select({ _id: 1 })
      .lean();

    if (conflict) {
      throw new AppError(
        409,
        `Exercise order ${order} already exists in this lesson. Use a unique order.`,
      );
    }
  }

  async create(data: unknown) {
    const payload = this.normalizeInputPayload(data);
    const lessonId = this.toIdString(payload.lesson);
    if (!lessonId) {
      throw new AppError(400, "Lesson is required for exercise creation.");
    }

    const explicitOrderProvided = Object.prototype.hasOwnProperty.call(
      payload,
      "order",
    );

    if (explicitOrderProvided) {
      const requestedOrder = this.toPositiveOrder(payload.order);
      if (!requestedOrder) {
        throw new AppError(400, "Exercise order must be an integer >= 1.");
      }

      await this.ensureUniqueLessonOrder(lessonId, requestedOrder);
      payload.order = requestedOrder;
    } else {
      payload.order = await this.getNextLessonOrder(lessonId);
    }

    return super.create(payload);
  }

  async update(id: string, data: unknown) {
    const existing = await this.findById(id);
    const payload = this.normalizeInputPayload(data, existing);

    const lessonUpdated = Object.prototype.hasOwnProperty.call(
      payload,
      "lesson",
    );
    const orderUpdated = Object.prototype.hasOwnProperty.call(payload, "order");

    if (lessonUpdated || orderUpdated) {
      const targetLessonId = this.toIdString(
        lessonUpdated ? payload.lesson : existing.lesson,
      );
      if (!targetLessonId) {
        throw new AppError(400, "Lesson is required for exercise update.");
      }

      const targetOrder = this.toPositiveOrder(
        orderUpdated ? payload.order : existing.order,
      );
      if (!targetOrder) {
        throw new AppError(400, "Exercise order must be an integer >= 1.");
      }

      await this.ensureUniqueLessonOrder(targetLessonId, targetOrder, id);

      if (orderUpdated) {
        payload.order = targetOrder;
      }
    }

    return super.update(id, payload);
  }

  async listByLesson(lessonId: string, type?: string) {
    const exercises = await this.repository.findByLesson(lessonId, type);
    return exercises.map((exercise) => this.toLearnerPayload(exercise));
  }

  async listByQuery(query: Record<string, unknown>) {
    const builder = new QueryBuilder(this.repository.getModel(), query)
      .filter(["lesson", "course", "type", "section"])
      .sort("order,section");

    if (query.page || query.limit) {
      builder.paginate();
    }

    return builder.execute();
  }

  getTypeOptions() {
    return Object.entries(EXERCISE_TYPE_LABELS).map(([value, label]) => ({
      value,
      label,
    }));
  }

  private toLearnerPayload(exercise: IExerciseDocument) {
    const result = exercise.toObject({ virtuals: false }) as Record<
      string,
      unknown
    >;
    const type = String(result.type);

    const hasUsableExample = () => {
      if (
        !result.example ||
        typeof result.example !== "object" ||
        Array.isArray(result.example)
      ) {
        return false;
      }

      return Object.keys(result.example as Record<string, unknown>).length > 0;
    };

    if (
      Array.isArray(result.questions) &&
      (result.questions as unknown[]).length > 0
    ) {
      const questionList = result.questions as Array<Record<string, unknown>>;
      const firstQuestion = questionList[0] ?? {};

      if (!hasUsableExample()) {
        const fallbackExample: Record<string, unknown> = {
          ...firstQuestion,
          order: 0,
        };

        if (
          type === "listen-choose-picture" ||
          type === "read-choose-picture"
        ) {
          const missingAnswer =
            this.deriveMissingPictureChoiceAnswer(questionList);
          if (missingAnswer) {
            fallbackExample.answer = missingAnswer;
          }
        }

        result.example = fallbackExample;
      }

      if (
        (type === "listen-choose-picture" || type === "read-choose-picture") &&
        Array.isArray(result.pictures)
      ) {
        result.options = (
          result.pictures as Array<Record<string, unknown>>
        ).map((picture) => ({
          id: String(picture.order ?? ""),
          imageUrl: String(picture.url ?? ""),
        }));
        result.correctOptionId = String(firstQuestion.answer ?? "");
        if (type === "listen-choose-picture") {
          const audioUrl = this.resolvePayloadAudioUrl(result);
          if (audioUrl) {
            result.audioUrl = audioUrl;
          }
        }
      }

      if (
        (type === "listen-choose-options" ||
          type === "read-choose-options" ||
          type === "choose-right-answers") &&
        Array.isArray(firstQuestion.options)
      ) {
        result.question = String(firstQuestion.zh ?? firstQuestion.en ?? "");
        result.options = (
          firstQuestion.options as Array<Record<string, unknown>>
        ).map((option) => ({
          id: String(option.order ?? ""),
          text: String(option.zh ?? option.en ?? ""),
        }));
        result.correctOptionId = String(firstQuestion.answer ?? "");
        if (type === "listen-choose-options") {
          const audioUrl = this.resolvePayloadAudioUrl(result);
          if (audioUrl) {
            result.audioUrl = audioUrl;
          }
        }
      }

      if (
        type === "listen-decide-true-false-picture" ||
        type === "listen-decide-true-false-sentence" ||
        type === "read-decide-true-false-sentence"
      ) {
        result.statement = String(firstQuestion.zh ?? firstQuestion.en ?? "");
        result.isTrue = Boolean(firstQuestion.answer);
        if (type === "listen-decide-true-false-picture") {
          result.imageUrl = firstQuestion.picture;
          const audioUrl = this.resolvePayloadAudioUrl(result);
          if (audioUrl) {
            result.audioUrl = audioUrl;
          }
        }
        if (
          type === "listen-decide-true-false-sentence" ||
          type === "read-decide-true-false-sentence"
        ) {
          const sentenceZh = String(firstQuestion.sentenceZh ?? "");
          const sentenceEn = String(firstQuestion.sentenceEn ?? "");
          const sentencePinyin = String(firstQuestion.sentencePinyin ?? "");

          if (sentenceZh) {
            result.sentenceZh = sentenceZh;
          }
          if (sentenceEn) {
            result.sentenceEn = sentenceEn;
          }
          if (sentencePinyin) {
            result.sentencePinyin = sentencePinyin;
          }
        }
        if (type === "listen-decide-true-false-sentence") {
          const audioUrl = this.resolvePayloadAudioUrl(result);
          if (audioUrl) {
            result.audioUrl = audioUrl;
          }
        }
      }

      if (type === "fill-the-blanks") {
        result.sentence = String(firstQuestion.zh ?? "");
        const optionTextByOrder = new Map<string, string>();
        if (Array.isArray(result.options)) {
          result.options = (
            result.options as Array<Record<string, unknown> | string>
          ).map((option, optionIndex) => {
            if (typeof option === "string") {
              const normalized = option.trim();
              if (normalized) {
                const inferredOrder = String.fromCharCode(65 + optionIndex);
                optionTextByOrder.set(inferredOrder, normalized);
              }
              return option;
            }

            const order = String(option.order ?? option.id ?? "")
              .trim()
              .toUpperCase();
            const label = String(
              option.zh ?? option.en ?? option.text ?? "",
            ).trim();
            if (order && label) {
              optionTextByOrder.set(order, label);
            }
            return label;
          });
        }

        const rawAnswer = String(firstQuestion.answer ?? "").trim();
        const normalizedAnswer = rawAnswer.toUpperCase();
        result.correctAnswer =
          optionTextByOrder.get(normalizedAnswer) ?? rawAnswer;
      }

      if (type === "match-sentences" && Array.isArray(result.options)) {
        const optionsByOrder = new Map(
          (result.options as Array<Record<string, unknown>>).map((option) => [
            String(option.order ?? ""),
            String(option.zh ?? option.en ?? ""),
          ]),
        );

        result.pairs = (result.questions as Array<Record<string, unknown>>).map(
          (question) => ({
            left: String(question.zh ?? question.en ?? ""),
            right: optionsByOrder.get(String(question.answer ?? "")) ?? "",
          }),
        );

        if (result.example && typeof result.example === "object") {
          const exampleRecord = result.example as Record<string, unknown>;

          if (!Array.isArray(exampleRecord.options)) {
            exampleRecord.options = result.options;
          }

          const firstPair = (result.pairs as Array<Record<string, unknown>>)[0];
          const firstLeft = String(firstPair?.left ?? "").trim();
          const firstRight = String(firstPair?.right ?? "").trim();

          if (!String(exampleRecord.zh ?? "").trim() && firstLeft) {
            exampleRecord.zh = firstLeft;
          }
          if (!String(exampleRecord.en ?? "").trim() && firstLeft) {
            exampleRecord.en = firstLeft;
          }

          const fallbackAnswer = this.resolveAnswerOrder(
            firstRight,
            this.toLegacyQuestionOptions(result.options),
          );
          const normalizedAnswer = this.resolveAnswerOrder(
            String(exampleRecord.answer ?? ""),
            this.toLegacyQuestionOptions(result.options),
          );

          if (normalizedAnswer) {
            exampleRecord.answer = normalizedAnswer;
          } else if (fallbackAnswer) {
            exampleRecord.answer = fallbackAnswer;
          }

          if (!Number.isFinite(Number(exampleRecord.order))) {
            exampleRecord.order = 0;
          }
        }
      }

      if (type === "rearrange-words") {
        const words = Array.isArray(firstQuestion.words)
          ? (firstQuestion.words as Array<Record<string, unknown>>)
          : [];
        const ordered = words
          .slice()
          .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
          .map((word) => String(word.zh ?? word.en ?? ""));

        result.correctOrder = ordered;
        result.words = [...ordered].sort(() => Math.random() - 0.5);
      }
    }

    if (!hasUsableExample()) {
      const legacyExample = this.buildLegacyExampleFallback(type, result);
      if (legacyExample) {
        result.example = legacyExample;
      }
    }

    if (type === "fill-the-blanks") {
      const optionTextByOrder = new Map<string, string>();
      if (Array.isArray(result.options)) {
        result.options = (
          result.options as Array<Record<string, unknown> | string>
        ).map((option, optionIndex) => {
          if (typeof option === "string") {
            const normalized = option.trim();
            if (normalized) {
              const inferredOrder = String.fromCharCode(65 + optionIndex);
              optionTextByOrder.set(inferredOrder, normalized);
            }
            return option;
          }

          const order = String(option.order ?? option.id ?? "")
            .trim()
            .toUpperCase();
          const label = String(
            option.zh ?? option.en ?? option.text ?? "",
          ).trim();
          if (order && label) {
            optionTextByOrder.set(order, label);
          }
          return label;
        });
      }

      const rawAnswer = String(result.correctAnswer ?? "").trim();
      const normalizedAnswer = rawAnswer.toUpperCase();
      if (rawAnswer) {
        result.correctAnswer =
          optionTextByOrder.get(normalizedAnswer) ?? rawAnswer;
      }

      if (
        !result.sentence &&
        result.example &&
        typeof result.example === "object"
      ) {
        const exampleRecord = result.example as Record<string, unknown>;
        result.sentence = String(exampleRecord.zh ?? exampleRecord.en ?? "");
      }
    }

    if (Array.isArray(result.questions)) {
      result.questions = undefined;
    }

    return result;
  }
}
