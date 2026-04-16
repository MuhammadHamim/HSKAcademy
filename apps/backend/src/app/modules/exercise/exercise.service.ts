import { injectable, inject } from "tsyringe";
import nodejieba from "nodejieba";
import { BaseService } from "@/lib/core/BaseService.js";
import { QueryBuilder } from "@/lib/core/QueryBuilder.js";
import AppError from "@/lib/errors/AppError.js";
import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";
import { IExerciseDocument } from "./exercise.interface.js";
import { ExerciseRepository } from "./exercise.repository.js";
import { EXERCISE_TYPE_LABELS } from "./exercise.constant.js";
import { normalizeExercisePayloadPinyin } from "./exercise.pinyin.js";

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

  private containsChinese(text: string) {
    return /[\u3400-\u9fff]/.test(text);
  }

  private toPinyinText(text: string) {
    const trimmed = text.trim();
    if (!trimmed) {
      return "";
    }

    return toPinyinOrSelf(trimmed);
  }

  private sanitizeRearrangeToken(token: string) {
    return token
      .trim()
      .replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, "")
      .trim();
  }

  private tokenizeRearrangeSentence(sentenceZh: string) {
    const rawTokens = nodejieba.cut(sentenceZh, true);
    const normalizedTokens = rawTokens
      .map((token) => this.sanitizeRearrangeToken(token))
      .filter(Boolean);

    if (normalizedTokens.length >= 2) {
      return normalizedTokens;
    }

    const fallbackTokens = sentenceZh
      .split(/\s+/)
      .map((token) => this.sanitizeRearrangeToken(token))
      .filter(Boolean);

    if (fallbackTokens.length >= 2) {
      return fallbackTokens;
    }

    const compactText = sentenceZh.replace(
      /[\s，。！？；：、,.!?;:()\[\]{}《》【】"'“”‘’]/g,
      "",
    );
    const charTokens = Array.from(compactText)
      .map((token) => token.trim())
      .filter(Boolean);

    if (charTokens.length >= 2) {
      return charTokens;
    }

    throw new AppError(
      400,
      `Unable to tokenize sentence: "${sentenceZh}". Please provide a valid Chinese sentence with at least 2 words.`,
    );
  }

  private shuffleItems<T>(items: T[]) {
    const cloned = [...items];
    for (let index = cloned.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [cloned[index], cloned[randomIndex]] = [
        cloned[randomIndex],
        cloned[index],
      ];
    }
    return cloned;
  }

  private parseRearrangeTitlesFromInput(
    lines: string[],
    firstQuestionLine: number,
  ) {
    const headingLines = lines
      .slice(0, firstQuestionLine)
      .map((line) => line.trim())
      .filter(Boolean)
      .filter((line) => !/^(?:example|例如)\s*[:：]?/i.test(line));

    const titleZh =
      headingLines.find((line) => this.containsChinese(line)) ?? "连词成句";
    const titleEn =
      headingLines.find((line) => !this.containsChinese(line)) ??
      "Rearrange the words/phrases to make sentences.";

    return {
      titleZh: titleZh.trim(),
      titleEn: titleEn.trim(),
    };
  }

  private parseRearrangeQuestionsFromInput(lines: string[]) {
    const questionHeadingPattern = /^(\d+)\s*[.)、:：]\s*(.+)$/;
    const questionStartIndexes = lines.reduce<number[]>((acc, line, index) => {
      if (questionHeadingPattern.test(line.trim())) {
        acc.push(index);
      }
      return acc;
    }, []);

    if (questionStartIndexes.length === 0) {
      const fallback = this.parseRearrangeQuestionsFromPlainLines(lines);
      if (fallback.questions.length > 0) {
        return fallback;
      }

      throw new AppError(
        400,
        "No question lines found. Use lines like '36. 下课了就去买书。' or plain Chinese sentence lines followed by Meaning lines.",
      );
    }

    const questions = questionStartIndexes
      .map((startLineIndex, questionIndex) => {
        const endLineIndex =
          questionStartIndexes[questionIndex + 1] ?? lines.length;
        const heading = lines[startLineIndex]?.trim() ?? "";
        const headingMatch = heading.match(questionHeadingPattern);
        const sentenceZh = headingMatch?.[2]?.trim() ?? "";

        if (!sentenceZh) {
          return null;
        }

        const meaningLines: string[] = [];
        let collectMeaning = false;

        for (
          let lineIndex = startLineIndex + 1;
          lineIndex < endLineIndex;
          lineIndex += 1
        ) {
          const currentLine = lines[lineIndex]?.trim() ?? "";
          if (!currentLine) {
            if (collectMeaning && meaningLines.length > 0) {
              meaningLines.push("");
            }
            continue;
          }

          const meaningMatch = currentLine.match(/^meaning\s*[:：]\s*(.*)$/i);
          if (meaningMatch) {
            collectMeaning = true;
            const inlineMeaning = meaningMatch[1]?.trim() ?? "";
            if (inlineMeaning) {
              meaningLines.push(inlineMeaning);
            }
            continue;
          }

          if (collectMeaning) {
            if (/^[a-z][a-z\s]*\s*[:：]/i.test(currentLine)) {
              collectMeaning = false;
              continue;
            }

            meaningLines.push(currentLine);
          }
        }

        return {
          sentenceZh,
          sentenceEn: meaningLines.join(" ").replace(/\s+/g, " ").trim(),
        };
      })
      .filter(
        (
          question,
        ): question is {
          sentenceZh: string;
          sentenceEn: string;
        } => question !== null,
      );

    if (questions.length === 0) {
      throw new AppError(
        400,
        "Unable to parse any rearrange questions from the pasted text.",
      );
    }

    return {
      firstQuestionLine: questionStartIndexes[0] ?? 0,
      questions,
    };
  }

  private isRearrangeHeadingLine(line: string) {
    const trimmed = line.trim();
    if (!trimmed) {
      return true;
    }

    if (/^(?:example|例如)\s*[:：]?/i.test(trimmed)) {
      return true;
    }

    if (/^第\s*\d+\s*[-—–~到至]\s*\d+\s*题\s*[:：]?/i.test(trimmed)) {
      return true;
    }

    if (
      /^questions?\s*\d+\s*[-—–~]\s*\d+\s*[:：]?/i.test(trimmed) ||
      /rearrange\s+the\s+words?/i.test(trimmed)
    ) {
      return true;
    }

    if (/连词成句/.test(trimmed) && /第\s*\d+/.test(trimmed)) {
      return true;
    }

    return false;
  }

  private parseRearrangeQuestionsFromPlainLines(lines: string[]) {
    const questions: Array<{ sentenceZh: string; sentenceEn: string }> = [];
    let currentSentence = "";
    let currentMeaningLines: string[] = [];
    let firstQuestionLine = -1;
    let collectingMeaning = false;

    const commitCurrent = () => {
      const sentenceZh = currentSentence.trim();
      if (!sentenceZh) {
        return;
      }

      questions.push({
        sentenceZh,
        sentenceEn: currentMeaningLines.join(" ").replace(/\s+/g, " ").trim(),
      });

      currentSentence = "";
      currentMeaningLines = [];
      collectingMeaning = false;
    };

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const currentLine = lines[lineIndex]?.trim() ?? "";
      if (!currentLine) {
        if (collectingMeaning && currentMeaningLines.length > 0) {
          currentMeaningLines.push("");
        }
        continue;
      }

      const meaningMatch = currentLine.match(/^meaning\s*[:：]\s*(.*)$/i);
      if (meaningMatch) {
        if (currentSentence) {
          collectingMeaning = true;
          const inlineMeaning = meaningMatch[1]?.trim() ?? "";
          if (inlineMeaning) {
            currentMeaningLines.push(inlineMeaning);
          }
        }
        continue;
      }

      if (this.isRearrangeHeadingLine(currentLine)) {
        continue;
      }

      const isSentenceCandidate = this.containsChinese(currentLine);

      if (isSentenceCandidate) {
        if (firstQuestionLine < 0) {
          firstQuestionLine = lineIndex;
        }

        commitCurrent();
        currentSentence = currentLine;
        currentMeaningLines = [];
        collectingMeaning = false;
        continue;
      }

      if (collectingMeaning && currentSentence) {
        currentMeaningLines.push(currentLine);
      }
    }

    commitCurrent();

    return {
      firstQuestionLine: firstQuestionLine >= 0 ? firstQuestionLine : 0,
      questions,
    };
  }

  private toLearnerRearrangeQuestion(
    question: Record<string, unknown>,
    questionIndex: number,
    type: string,
  ) {
    const sourceWords = Array.isArray(question.words)
      ? (question.words as Array<Record<string, unknown>>)
      : [];
    const sourceSentences = Array.isArray(question.sentences)
      ? (question.sentences as Array<Record<string, unknown>>)
      : [];

    const sourceParts =
      type === "rearrange-sentences"
        ? sourceSentences.length > 0
          ? sourceSentences
          : sourceWords
        : sourceWords.length > 0
          ? sourceWords
          : sourceSentences;

    const orderedWords = sourceParts
      .slice()
      .sort(
        (a, b) =>
          (this.toPositiveOrderLike(a.order) ?? Number.MAX_SAFE_INTEGER) -
          (this.toPositiveOrderLike(b.order) ?? Number.MAX_SAFE_INTEGER),
      )
      .map((word, wordIndex) => {
        const zh = String(word.zh ?? word.en ?? "").trim();
        if (!zh) {
          return null;
        }

        const en = String(word.en ?? "").trim() || zh;
        const pinyinText =
          String(word.pinyin ?? "").trim() || this.toPinyinText(zh);

        return {
          id: `${questionIndex + 1}-${wordIndex + 1}`,
          zh,
          en,
          pinyin: pinyinText,
          order: this.toPositiveOrderLike(word.order) ?? wordIndex + 1,
        };
      })
      .filter(
        (
          word,
        ): word is {
          id: string;
          zh: string;
          en: string;
          pinyin: string;
          order: number;
        } => word !== null,
      );

    if (orderedWords.length < 2) {
      return null;
    }

    const partByOrder = new Map(orderedWords.map((word) => [word.order, word]));

    const configuredAnswerTokens = this.parseRearrangeAnswerSequence(
      question.answerSequence,
    );
    const configuredAnswerOrder = (
      configuredAnswerTokens.length > 0
        ? configuredAnswerTokens
        : this.parseRearrangeAnswerSequence(question.answerOrder)
    )
      .map((entry) => this.toPositiveOrderLike(entry))
      .filter((entry): entry is number => entry !== null);

    const resolvedSentenceOrder =
      type === "rearrange-sentences" &&
      configuredAnswerOrder.length === orderedWords.length
        ? configuredAnswerOrder
            .map((order) => partByOrder.get(order))
            .filter(
              (
                word,
              ): word is {
                id: string;
                zh: string;
                en: string;
                pinyin: string;
                order: number;
              } => word !== undefined,
            )
        : orderedWords;

    const fallbackSentenceZh = resolvedSentenceOrder
      .map((word) => word.zh)
      .join("");
    const sentenceZh =
      String(question.sentenceZh ?? "").trim() || fallbackSentenceZh;
    const sentenceEn = String(question.sentenceEn ?? "").trim();
    const sentencePinyin =
      String(question.sentencePinyin ?? "").trim() ||
      this.toPinyinText(sentenceZh);

    return {
      order: Number(question.order ?? questionIndex + 1) || questionIndex + 1,
      sentenceZh,
      sentenceEn,
      sentencePinyin,
      correctOrder: resolvedSentenceOrder.map((word) => word.zh),
      wordBank: this.shuffleItems(orderedWords),
    };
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

  private toRecordArray(source: unknown) {
    if (!Array.isArray(source)) {
      return [] as Record<string, unknown>[];
    }

    return source
      .map((entry) => this.toRecord(entry))
      .filter((entry) => Object.keys(entry).length > 0);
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

    const exerciseType = this.toNonEmptyString(
      normalizedPayload.type ?? existing?.type,
    );
    if (exerciseType === "rearrange-sentences") {
      this.normalizeRearrangeSentencesOrderFields(normalizedPayload);
    }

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

    const hasExamplesInPayload = Object.prototype.hasOwnProperty.call(
      payload,
      "examples",
    );
    const sourceExamples = hasExamplesInPayload
      ? payload.examples
      : existing?.examples;
    const normalizedExamples = this.toRecordArray(sourceExamples)
      .map((sourceExample, index) =>
        this.normalizeExampleByQuestionShape(firstQuestion, sourceExample),
      )
      .filter((example): example is Record<string, unknown> =>
        Boolean(example && Object.keys(example).length > 0),
      )
      .map((example, index) => {
        const orderValue = example.order;
        return {
          ...example,
          order:
            typeof orderValue === "number" && Number.isFinite(orderValue)
              ? Math.trunc(orderValue)
              : index,
        };
      });

    if (hasExamplesInPayload || normalizedExamples.length > 0) {
      normalizedPayload.examples = normalizedExamples;
    }

    const hasExampleInPayload = Object.prototype.hasOwnProperty.call(
      payload,
      "example",
    );
    const sourceExample = hasExampleInPayload
      ? payload.example
      : (normalizedExamples[0] ??
        (hasQuestionsInPayload
          ? (existing?.example ?? firstQuestion)
          : undefined));

    if (sourceExample !== undefined) {
      const normalizedExample = this.normalizeExampleByQuestionShape(
        firstQuestion,
        sourceExample,
      );

      if (normalizedExample) {
        const orderValue = normalizedExample.order;
        normalizedPayload.example = {
          ...normalizedExample,
          order:
            typeof orderValue === "number" && Number.isFinite(orderValue)
              ? Math.trunc(orderValue)
              : 0,
        };
      }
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

  private toPositiveOrderLike(value: unknown): number | null {
    const numeric = this.toPositiveOrder(value);
    if (numeric !== null) {
      return numeric;
    }

    if (typeof value !== "string") {
      return null;
    }

    const normalized = value.trim().toUpperCase();
    if (!/^[A-Z]+$/.test(normalized)) {
      return null;
    }

    let parsed = 0;
    for (const char of normalized) {
      parsed = parsed * 26 + (char.charCodeAt(0) - 64);
    }

    return parsed >= 1 ? parsed : null;
  }

  private toOrderLetters(value: number): string {
    let normalized = Math.max(1, Math.trunc(value));
    let result = "";

    while (normalized > 0) {
      const offset = (normalized - 1) % 26;
      result = String.fromCharCode(65 + offset) + result;
      normalized = Math.floor((normalized - 1) / 26);
    }

    return result;
  }

  private toOrderLabel(value: unknown, fallbackOrder: number): string {
    if (typeof value === "string") {
      const normalized = value.trim().toUpperCase();
      if (/^[A-Z]+$/.test(normalized)) {
        return normalized;
      }

      const parsedNumeric = this.toPositiveOrder(normalized);
      if (parsedNumeric !== null) {
        return this.toOrderLetters(parsedNumeric);
      }
    }

    const parsed = this.toPositiveOrderLike(value) ?? fallbackOrder;
    return this.toOrderLetters(parsed);
  }

  private parseRearrangeAnswerSequence(value: unknown): string[] {
    if (Array.isArray(value)) {
      return value
        .map((entry, index) => this.toOrderLabel(entry, index + 1))
        .filter((entry) => entry.length > 0);
    }

    const normalized = this.toNonEmptyString(value).toUpperCase();
    if (!normalized) {
      return [];
    }

    if (/^[A-Z]+$/.test(normalized)) {
      return Array.from(normalized);
    }

    return normalized
      .split(/[\s,\/\-|>]+/)
      .map((entry, index) => this.toOrderLabel(entry, index + 1))
      .filter((entry) => entry.length > 0);
  }

  private normalizeRearrangeSentencesOrderFields(
    payload: Record<string, unknown>,
  ) {
    const normalizeEntry = (entry: Record<string, unknown>) => {
      const sentences = Array.isArray(entry.sentences)
        ? (entry.sentences as unknown[])
        : [];

      const normalizedSentenceOrders: string[] = [];

      sentences.forEach((sentence, sentenceIndex) => {
        const sentenceRecord = this.toRecord(sentence);
        if (Object.keys(sentenceRecord).length === 0) {
          return;
        }

        const normalizedOrder = this.toOrderLabel(
          sentenceRecord.order,
          sentenceIndex + 1,
        );

        sentenceRecord.order = normalizedOrder;
        normalizedSentenceOrders.push(normalizedOrder);
      });

      const configuredAnswerSequence = this.parseRearrangeAnswerSequence(
        entry.answerSequence,
      );
      const configuredAnswerOrder = this.parseRearrangeAnswerSequence(
        entry.answerOrder,
      );
      const defaultAnswerOrder = normalizedSentenceOrders
        .slice()
        .sort(
          (left, right) =>
            (this.toPositiveOrderLike(left) ?? Number.MAX_SAFE_INTEGER) -
            (this.toPositiveOrderLike(right) ?? Number.MAX_SAFE_INTEGER),
        );
      const candidateOrder =
        configuredAnswerSequence.length > 0
          ? configuredAnswerSequence
          : configuredAnswerOrder;

      const seen = new Set<string>();
      const isValidCandidate =
        candidateOrder.length === defaultAnswerOrder.length &&
        candidateOrder.every((order) => {
          if (!defaultAnswerOrder.includes(order)) {
            return false;
          }

          if (seen.has(order)) {
            return false;
          }

          seen.add(order);
          return true;
        });

      const resolvedAnswerOrder = isValidCandidate
        ? candidateOrder
        : defaultAnswerOrder;

      if (resolvedAnswerOrder.length > 0) {
        entry.answerOrder = [...resolvedAnswerOrder];
        entry.answerSequence = resolvedAnswerOrder.join("");
      }
    };

    const normalizeEntries = (value: unknown) => {
      if (!Array.isArray(value)) {
        return;
      }

      value.forEach((entry) => {
        const entryRecord = this.toRecord(entry);
        if (Object.keys(entryRecord).length === 0) {
          return;
        }

        normalizeEntry(entryRecord);
      });
    };

    normalizeEntries(payload.questions);
    normalizeEntries(payload.examples);

    const exampleRecord = this.toRecord(payload.example);
    if (Object.keys(exampleRecord).length > 0) {
      normalizeEntry(exampleRecord);
      payload.example = exampleRecord;
    }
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
    const exerciseType = this.toNonEmptyString(payload.type);

    if (exerciseType) {
      normalizeExercisePayloadPinyin(payload, exerciseType);
    }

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
    const exerciseType =
      this.toNonEmptyString(payload.type) ||
      this.toNonEmptyString(existing.type);

    if (exerciseType) {
      normalizeExercisePayloadPinyin(payload, exerciseType);
    }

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
      .sort("order,section")
      .lean();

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

  parseRearrangeWordsAutoFill(input: string) {
    const normalizedInput = input.replace(/\r\n?/g, "\n").trim();
    if (!normalizedInput) {
      throw new AppError(400, "Paste text is empty.");
    }

    const lines = normalizedInput.split("\n");
    const parsed = this.parseRearrangeQuestionsFromInput(lines);
    const { titleZh, titleEn } = this.parseRearrangeTitlesFromInput(
      lines,
      parsed.firstQuestionLine,
    );

    const questions = parsed.questions.map((question, questionIndex) => {
      const tokens = this.tokenizeRearrangeSentence(question.sentenceZh);

      return {
        order: questionIndex + 1,
        sentenceZh: question.sentenceZh,
        sentenceEn: question.sentenceEn,
        sentencePinyin: this.toPinyinText(question.sentenceZh),
        words: tokens.map((token, tokenIndex) => ({
          zh: token,
          en: "",
          pinyin: this.toPinyinText(token),
          order: tokenIndex + 1,
        })),
      };
    });

    return {
      type: "rearrange-words",
      titleZh,
      titleEn,
      payloadPatch: {
        questions,
        example: questions[0]
          ? {
              ...questions[0],
              order: 0,
            }
          : undefined,
      },
      summary: `Auto-filled ${questions.length} rearrange question(s) with nodejieba tokenization.`,
    };
  }

  private toLearnerPayload(
    exercise: IExerciseDocument | Record<string, unknown>,
  ) {
    const exerciseLike = exercise as {
      toObject?: (options?: { virtuals?: boolean }) => unknown;
    };

    const result = (
      typeof exerciseLike.toObject === "function"
        ? exerciseLike.toObject({ virtuals: false })
        : exercise
    ) as Record<string, unknown>;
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

    const getUsableExamples = () =>
      this.toRecordArray(result.examples).map((example, index) => {
        const orderValue = example.order;
        return {
          ...example,
          order:
            typeof orderValue === "number" && Number.isFinite(orderValue)
              ? Math.trunc(orderValue)
              : index,
        };
      });

    const usableExamples = getUsableExamples();

    if (!hasUsableExample() && usableExamples.length > 0) {
      const firstExample = usableExamples[0] ?? {};
      result.example = {
        ...firstExample,
        order: Number.isFinite(Number(firstExample.order))
          ? Math.trunc(Number(firstExample.order))
          : 0,
      };
    }

    if (usableExamples.length === 0 && hasUsableExample()) {
      result.examples = [
        {
          ...(result.example as Record<string, unknown>),
          order: Number.isFinite(
            Number((result.example as Record<string, unknown>).order),
          )
            ? Math.trunc(
                Number((result.example as Record<string, unknown>).order),
              )
            : 0,
        },
      ];
    } else if (usableExamples.length > 0) {
      result.examples = usableExamples;
    }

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
        result.sentence = String(firstQuestion.zh ?? firstQuestion.en ?? "");
        const optionTextByOrder = new Map<string, string>();
        if (Array.isArray(result.options)) {
          (result.options as Array<Record<string, unknown> | string>).forEach(
            (option, optionIndex) => {
              if (typeof option === "string") {
                const normalized = option.trim();
                if (normalized) {
                  const inferredOrder = String.fromCharCode(65 + optionIndex);
                  optionTextByOrder.set(inferredOrder, normalized);
                }
                return;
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
            },
          );
        }

        const rawAnswer = String(firstQuestion.answer ?? "").trim();
        const normalizedAnswer = rawAnswer.toUpperCase();
        if (rawAnswer) {
          result.correctAnswer =
            optionTextByOrder.get(normalizedAnswer) ?? rawAnswer;
        }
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

      if (type === "rearrange-words" || type === "rearrange-sentences") {
        const learnerQuestions = questionList
          .map((question, questionIndex) =>
            this.toLearnerRearrangeQuestion(question, questionIndex, type),
          )
          .filter(
            (
              question,
            ): question is {
              order: number;
              sentenceZh: string;
              sentenceEn: string;
              sentencePinyin: string;
              correctOrder: string[];
              wordBank: Array<{
                id: string;
                zh: string;
                en: string;
                pinyin: string;
                order: number;
              }>;
            } => question !== null,
          );

        if (learnerQuestions.length > 0) {
          const firstLearnerQuestion = learnerQuestions[0];

          result.rearrangeQuestions = learnerQuestions;
          result.correctOrder = [...firstLearnerQuestion.correctOrder];

          if (type === "rearrange-sentences") {
            result.sentences = firstLearnerQuestion.wordBank.map((word) => ({
              zh: word.zh,
              en: word.en,
              pinyin: word.pinyin,
              order: this.toOrderLabel(word.order, word.order),
            }));
          } else {
            result.words = firstLearnerQuestion.wordBank.map((word) => word.zh);
          }

          result.sentenceZh = firstLearnerQuestion.sentenceZh;
          result.sentenceEn = firstLearnerQuestion.sentenceEn;
          result.sentencePinyin = firstLearnerQuestion.sentencePinyin;
        }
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
        (result.options as Array<Record<string, unknown> | string>).forEach(
          (option, optionIndex) => {
            if (typeof option === "string") {
              const normalized = option.trim();
              if (normalized) {
                const inferredOrder = String.fromCharCode(65 + optionIndex);
                optionTextByOrder.set(inferredOrder, normalized);
              }
              return;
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
          },
        );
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

    return result;
  }
}
