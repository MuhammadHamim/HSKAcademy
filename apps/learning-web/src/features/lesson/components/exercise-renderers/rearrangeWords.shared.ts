import type { IExercise } from "@repo/types";
import {
  toArray,
  toPositiveOrder,
  toRecord,
  toText,
  type GenericRecord,
} from "./shared";

type RearrangeCanonicalType = "rearrange-words" | "rearrange-sentences";

export type RearrangeWordsToken = {
  id: string;
  textZh: string;
  textPinyin?: string;
  textEnglish?: string;
  order: number;
  orderLabel?: string;
};

export type RearrangeWordsQuestion = {
  id: string;
  order: number;
  sentenceZh?: string;
  sentencePinyin?: string;
  sentenceEnglish?: string;
  tokens: RearrangeWordsToken[];
  correctTokenIds: string[];
};

function toIdText(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(Math.trunc(value));
  }

  return undefined;
}

function firstText(...values: unknown[]): string | undefined {
  for (const value of values) {
    const text = toText(value);
    if (text) {
      return text;
    }
  }

  return undefined;
}

function resolveUniqueId(args: {
  rawId: string | undefined;
  fallbackPrefix: string;
  fallbackIndex: number;
  usedIds: Set<string>;
}): string {
  const { rawId, fallbackPrefix, fallbackIndex, usedIds } = args;

  const base =
    (rawId && rawId.trim().length > 0 ? rawId.trim() : undefined) ??
    `${fallbackPrefix}-${fallbackIndex + 1}`;

  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }

  let suffix = 2;
  while (true) {
    const candidate = `${base}-${suffix}`;
    if (!usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }

    suffix += 1;
  }
}

function toShuffledArray<T>(items: T[]): T[] {
  const shuffled = items.slice();

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const temp = shuffled[index];
    shuffled[index] = shuffled[swapIndex] as T;
    shuffled[swapIndex] = temp as T;
  }

  return shuffled;
}

function toOrderLetters(value: number): string {
  let normalized = Math.max(1, Math.trunc(value));
  let result = "";

  while (normalized > 0) {
    const offset = (normalized - 1) % 26;
    result = String.fromCharCode(65 + offset) + result;
    normalized = Math.floor((normalized - 1) / 26);
  }

  return result;
}

function toOrderLabel(value: unknown, fallbackOrder: number): string {
  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    if (/^[A-Z]+$/.test(normalized)) {
      return normalized;
    }

    const parsedNumeric = Number(normalized);
    if (Number.isFinite(parsedNumeric)) {
      return toOrderLetters(Math.max(1, Math.trunc(parsedNumeric)));
    }
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return toOrderLetters(Math.max(1, Math.trunc(value)));
  }

  return toOrderLetters(fallbackOrder);
}

function resolveTokensFromWords(args: {
  wordsValue: unknown;
  tokenIdPrefix: string;
}): RearrangeWordsToken[] {
  const { wordsValue, tokenIdPrefix } = args;
  if (!Array.isArray(wordsValue)) {
    return [];
  }

  const usedIds = new Set<string>();
  const tokens: RearrangeWordsToken[] = [];

  wordsValue.forEach((wordEntry, index) => {
    if (typeof wordEntry === "string") {
      const text = toText(wordEntry);
      if (!text) {
        return;
      }

      const id = resolveUniqueId({
        rawId: undefined,
        fallbackPrefix: tokenIdPrefix,
        fallbackIndex: index,
        usedIds,
      });

      tokens.push({
        id,
        textZh: text,
        textEnglish: text,
        order: index + 1,
        orderLabel: toOrderLabel(index + 1, index + 1),
      });
      return;
    }

    const wordRecord = toRecord(wordEntry);
    if (!wordRecord) {
      return;
    }

    const textZh = firstText(
      wordRecord.zh,
      wordRecord.textZh,
      wordRecord.text,
      wordRecord.en,
    );
    if (!textZh) {
      return;
    }

    const id = resolveUniqueId({
      rawId: toIdText(wordRecord.id),
      fallbackPrefix: tokenIdPrefix,
      fallbackIndex: index,
      usedIds,
    });

    const resolvedOrder = toPositiveOrder(wordRecord.order, index + 1);

    tokens.push({
      id,
      textZh,
      textPinyin: toText(wordRecord.textPinyin ?? wordRecord.pinyin),
      textEnglish: firstText(
        wordRecord.en,
        wordRecord.textEn,
        wordRecord.textEnglish,
        wordRecord.english,
        wordRecord.wordEn,
        wordRecord.meaning,
        wordRecord.translationEn,
      ),
      order: resolvedOrder,
      orderLabel: toOrderLabel(wordRecord.order, resolvedOrder),
    });
  });

  return tokens;
}

function resolveCorrectIdsByTextSequence(
  sequence: string[],
  tokens: RearrangeWordsToken[],
): string[] {
  if (sequence.length === 0) {
    return [];
  }

  const buckets = new Map<string, string[]>();

  tokens.forEach((token) => {
    const key = token.textZh.trim().toLowerCase();
    if (!key) {
      return;
    }

    const existing = buckets.get(key);
    if (existing) {
      existing.push(token.id);
      return;
    }

    buckets.set(key, [token.id]);
  });

  const matchedIds: string[] = [];

  for (const text of sequence) {
    const key = text.trim().toLowerCase();
    if (!key) {
      return [];
    }

    const bucket = buckets.get(key);
    if (!bucket || bucket.length === 0) {
      return [];
    }

    const matchedId = bucket.shift();
    if (!matchedId) {
      return [];
    }

    matchedIds.push(matchedId);
  }

  return matchedIds;
}

function normalizeSentenceText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .toLowerCase();
}

function resolveCorrectIdsBySentenceText(
  sentence: string,
  tokens: RearrangeWordsToken[],
): string[] {
  const normalizedSentence = normalizeSentenceText(sentence);
  if (!normalizedSentence) {
    return [];
  }

  const normalizedTokenTexts = tokens.map((token) =>
    normalizeSentenceText(token.textZh),
  );
  const used = new Set<number>();

  const findMatch = (offset: number): string[] | null => {
    if (offset === normalizedSentence.length) {
      return [];
    }

    for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex += 1) {
      if (used.has(tokenIndex)) {
        continue;
      }

      const tokenText = normalizedTokenTexts[tokenIndex];
      if (!tokenText || !normalizedSentence.startsWith(tokenText, offset)) {
        continue;
      }

      used.add(tokenIndex);
      const remaining = findMatch(offset + tokenText.length);
      used.delete(tokenIndex);

      if (remaining) {
        return [tokens[tokenIndex]?.id ?? "", ...remaining].filter(Boolean);
      }
    }

    return null;
  };

  const matchedIds = findMatch(0);
  return matchedIds?.length === tokens.length ? matchedIds : [];
}

function resolveTextSequence(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => toText(entry))
    .filter((entry): entry is string => Boolean(entry));
}

function parsePositiveInteger(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const normalized = Math.trunc(value);
    return normalized >= 1 ? normalized : null;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) {
      const normalized = Math.trunc(parsed);
      return normalized >= 1 ? normalized : null;
    }

    if (/^[A-Z]$/.test(normalized)) {
      return normalized.charCodeAt(0) - 64;
    }
  }

  return null;
}

function parseOrderTokens(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value !== "string") {
    return [];
  }

  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return [];
  }

  if (/^[A-Z]+$/.test(normalized)) {
    return Array.from(normalized);
  }

  return normalized
    .split(/[\s,\/\-|>]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function buildQuestionFromLearnerRecord(args: {
  exercise: IExercise;
  questionRecord: GenericRecord;
  questionIndex: number;
  idPrefix: string;
}): RearrangeWordsQuestion | null {
  const { exercise, questionRecord, questionIndex, idPrefix } = args;

  const tokens = resolveTokensFromWords({
    wordsValue: questionRecord.wordBank,
    tokenIdPrefix: `${exercise._id}-${idPrefix}-q-${questionIndex + 1}-word`,
  });

  if (tokens.length < 2) {
    return null;
  }

  const orderedTokens = tokens
    .slice()
    .sort((left, right) => left.order - right.order);

  const textCorrectSequence = resolveTextSequence(questionRecord.correctOrder);
  const matchedByText = resolveCorrectIdsByTextSequence(
    textCorrectSequence,
    orderedTokens,
  );

  const correctTokenIds =
    matchedByText.length === orderedTokens.length
      ? matchedByText
      : orderedTokens.map((token) => token.id);

  const sentenceZh =
    toText(questionRecord.sentenceZh) ??
    correctTokenIds
      .map(
        (tokenId) =>
          orderedTokens.find((token) => token.id === tokenId)?.textZh,
      )
      .filter((text): text is string => Boolean(text))
      .join("");

  return {
    id: `${exercise._id}-${idPrefix}-q-${questionIndex + 1}`,
    order: toPositiveOrder(questionRecord.order, questionIndex + 1),
    sentenceZh,
    sentencePinyin: toText(questionRecord.sentencePinyin),
    sentenceEnglish: toText(
      questionRecord.sentenceEn ??
        questionRecord.sentenceEnglish ??
        questionRecord.correctSentenceEn,
    ),
    tokens,
    correctTokenIds,
  };
}

function buildQuestionFromCanonicalRecord(args: {
  exercise: IExercise;
  questionRecord: GenericRecord;
  questionIndex: number;
  idPrefix: string;
  rearrangeType: RearrangeCanonicalType;
}): RearrangeWordsQuestion | null {
  const { exercise, questionRecord, questionIndex, idPrefix, rearrangeType } =
    args;

  const sourceParts =
    rearrangeType === "rearrange-sentences"
      ? Array.isArray(questionRecord.sentences)
        ? questionRecord.sentences
        : questionRecord.words
      : Array.isArray(questionRecord.words)
        ? questionRecord.words
        : questionRecord.sentences;

  const tokens = resolveTokensFromWords({
    wordsValue: sourceParts,
    tokenIdPrefix: `${exercise._id}-${idPrefix}-q-${questionIndex + 1}-word`,
  });

  if (tokens.length < 2) {
    return null;
  }

  const orderedTokens = tokens
    .slice()
    .sort((left, right) => left.order - right.order);

  const sentenceZh =
    toText(questionRecord.sentenceZh) ??
    orderedTokens.map((token) => token.textZh).join("");

  const defaultCorrectTokenIds = orderedTokens.map((token) => token.id);
  const sentenceCorrectTokenIds = resolveCorrectIdsBySentenceText(
    sentenceZh,
    tokens,
  );
  const answerOrderSource = parseOrderTokens(questionRecord.answerSequence);
  const answerOrder = (
    answerOrderSource.length > 0
      ? answerOrderSource
      : parseOrderTokens(questionRecord.answerOrder)
  )
    .map((entry) => parsePositiveInteger(entry))
    .filter((entry): entry is number => entry !== null);
  const tokenIdByOrder = new Map(
    orderedTokens.map((token) => [token.order, token.id]),
  );

  const answerOrderTokenIds = answerOrder
    .map((order) => tokenIdByOrder.get(order))
    .filter((tokenId): tokenId is string => Boolean(tokenId));

  const resolvedCorrectTokenIds =
    rearrangeType === "rearrange-sentences" &&
    answerOrderTokenIds.length === orderedTokens.length
      ? answerOrderTokenIds
      : rearrangeType === "rearrange-words" &&
          sentenceCorrectTokenIds.length === tokens.length
        ? sentenceCorrectTokenIds
      : defaultCorrectTokenIds;

  return {
    id: `${exercise._id}-${idPrefix}-q-${questionIndex + 1}`,
    order: toPositiveOrder(questionRecord.order, questionIndex + 1),
    sentenceZh,
    sentencePinyin: toText(questionRecord.sentencePinyin),
    sentenceEnglish: toText(
      questionRecord.sentenceEn ??
        questionRecord.sentenceEnglish ??
        questionRecord.correctSentenceEn,
    ),
    tokens:
      rearrangeType === "rearrange-words" ? tokens : toShuffledArray(tokens),
    correctTokenIds: resolvedCorrectTokenIds,
  };
}

function buildFallbackLegacyQuestion(
  exercise: IExercise,
  payload: GenericRecord,
  idPrefix: string,
): RearrangeWordsQuestion | null {
  const sourceWords = Array.isArray(payload.words)
    ? payload.words
    : Array.isArray(payload.correctOrder)
      ? payload.correctOrder
      : [];

  const tokens = resolveTokensFromWords({
    wordsValue: sourceWords,
    tokenIdPrefix: `${exercise._id}-${idPrefix}-q-1-word`,
  });

  if (tokens.length < 2) {
    return null;
  }

  const orderedTokens = tokens
    .slice()
    .sort((left, right) => left.order - right.order);

  const textCorrectSequence = resolveTextSequence(payload.correctOrder);
  const matchedByText = resolveCorrectIdsByTextSequence(
    textCorrectSequence,
    orderedTokens,
  );

  const correctTokenIds =
    matchedByText.length === orderedTokens.length
      ? matchedByText
      : orderedTokens.map((token) => token.id);

  const sentenceZh =
    toText(payload.sentenceZh ?? payload.sentence) ??
    correctTokenIds
      .map(
        (tokenId) =>
          orderedTokens.find((token) => token.id === tokenId)?.textZh,
      )
      .filter((text): text is string => Boolean(text))
      .join("");

  return {
    id: `${exercise._id}-${idPrefix}-q-1`,
    order: 1,
    sentenceZh,
    sentencePinyin: toText(payload.sentencePinyin),
    sentenceEnglish: toText(
      payload.sentenceEn ??
        payload.sentenceEnglish ??
        payload.correctSentenceEn,
    ),
    tokens: toShuffledArray(tokens),
    correctTokenIds,
  };
}

function hasRenderableQuestion(question: RearrangeWordsQuestion): boolean {
  return question.tokens.length >= 2;
}

function sortQuestionsByOrder(
  left: RearrangeWordsQuestion,
  right: RearrangeWordsQuestion,
): number {
  return left.order - right.order;
}

export function resolveRearrangeWordsQuestions(
  exercise: IExercise,
  idPrefix = "rearrange-words",
): RearrangeWordsQuestion[] {
  const payload = exercise as unknown as GenericRecord;
  const rearrangeType: RearrangeCanonicalType =
    idPrefix === "rearrange-sentences"
      ? "rearrange-sentences"
      : "rearrange-words";

  if (
    Array.isArray(payload.rearrangeQuestions) &&
    payload.rearrangeQuestions.length > 0
  ) {
    const mapped = payload.rearrangeQuestions
      .map((questionEntry, index) => {
        const questionRecord = toRecord(questionEntry);
        if (!questionRecord) {
          return null;
        }

        return buildQuestionFromLearnerRecord({
          exercise,
          questionRecord,
          questionIndex: index,
          idPrefix,
        });
      })
      .filter(
        (question): question is RearrangeWordsQuestion =>
          question !== null && hasRenderableQuestion(question),
      )
      .sort(sortQuestionsByOrder);

    if (mapped.length > 0) {
      return mapped;
    }
  }

  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    const mapped = payload.questions
      .map((questionEntry, index) => {
        const questionRecord = toRecord(questionEntry);
        if (!questionRecord) {
          return null;
        }

        return buildQuestionFromCanonicalRecord({
          exercise,
          questionRecord,
          questionIndex: index,
          idPrefix,
          rearrangeType,
        });
      })
      .filter(
        (question): question is RearrangeWordsQuestion =>
          question !== null && hasRenderableQuestion(question),
      )
      .sort(sortQuestionsByOrder);

    if (mapped.length > 0) {
      return mapped;
    }
  }

  const fallbackQuestion = buildFallbackLegacyQuestion(
    exercise,
    payload,
    idPrefix,
  );
  return fallbackQuestion ? [fallbackQuestion] : [];
}

function buildExampleQuestionFromRecord(args: {
  exercise: IExercise;
  exampleRecord: GenericRecord;
  idPrefix: string;
  rearrangeType: RearrangeCanonicalType;
}): RearrangeWordsQuestion | null {
  const { exercise, exampleRecord, idPrefix, rearrangeType } = args;

  if (Array.isArray(exampleRecord.wordBank)) {
    return buildQuestionFromLearnerRecord({
      exercise,
      questionRecord: exampleRecord,
      questionIndex: 0,
      idPrefix: `${idPrefix}-example`,
    });
  }

  if (
    Array.isArray(exampleRecord.words) ||
    Array.isArray(exampleRecord.sentences)
  ) {
    const canonicalQuestion = buildQuestionFromCanonicalRecord({
      exercise,
      questionRecord: exampleRecord,
      questionIndex: 0,
      idPrefix: `${idPrefix}-example`,
      rearrangeType,
    });

    if (!canonicalQuestion) {
      return null;
    }

    return {
      ...canonicalQuestion,
      tokens: toShuffledArray(canonicalQuestion.tokens),
    };
  }

  return null;
}

export function resolveRearrangeWordsExample(
  exercise: IExercise,
  fallbackQuestion: RearrangeWordsQuestion | undefined,
  idPrefix = "rearrange-words",
): {
  exampleQuestion?: RearrangeWordsQuestion;
} {
  const payload = exercise as unknown as GenericRecord;
  const rearrangeType: RearrangeCanonicalType =
    idPrefix === "rearrange-sentences"
      ? "rearrange-sentences"
      : "rearrange-words";

  const rawExamples = toArray(payload.examples);
  const firstExampleFromArray = rawExamples
    .map((entry) => toRecord(entry))
    .find((record): record is GenericRecord => Boolean(record));
  const exampleRecord = firstExampleFromArray ?? toRecord(payload.example);

  if (exampleRecord) {
    const parsedExample = buildExampleQuestionFromRecord({
      exercise,
      exampleRecord,
      idPrefix,
      rearrangeType,
    });

    if (parsedExample && hasRenderableQuestion(parsedExample)) {
      return {
        exampleQuestion: {
          ...parsedExample,
          id: `${exercise._id}-${idPrefix}-example`,
          order: 0,
        },
      };
    }
  }

  if (!fallbackQuestion) {
    return {};
  }

  return {
    exampleQuestion: {
      ...fallbackQuestion,
      id: `${exercise._id}-${idPrefix}-example`,
      order: 0,
    },
  };
}
