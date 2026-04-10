import type { IExercise } from "@repo/types";
import {
  toPositiveOrder,
  toRecord,
  toText,
  toTrueFalseChoiceId,
  type TrueFalseChoiceId,
  type GenericRecord,
} from "./shared";

export type SentenceTrueFalseQuestion = {
  id: string;
  order: number;
  statementZh?: string;
  statementPinyin?: string;
  statementEnglish?: string;
  sentenceZh?: string;
  sentencePinyin?: string;
  sentenceEnglish?: string;
  correctChoiceId?: TrueFalseChoiceId;
};

function toQuestion(args: {
  exercise: IExercise;
  questionRecord: GenericRecord;
  index: number;
  idPrefix: string;
}): SentenceTrueFalseQuestion {
  const { exercise, questionRecord, index, idPrefix } = args;

  return {
    id:
      toText(questionRecord.id) ?? `${exercise._id}-${idPrefix}-q-${index + 1}`,
    order: toPositiveOrder(questionRecord.order, index + 1),
    statementZh: toText(
      questionRecord.zh ??
        questionRecord.statement ??
        questionRecord.question ??
        questionRecord.questionZh,
    ),
    statementPinyin: toText(
      questionRecord.questionPinyin ??
        questionRecord.statementPinyin ??
        questionRecord.pinyin,
    ),
    statementEnglish: toText(
      questionRecord.en ??
        questionRecord.questionEn ??
        questionRecord.textEnglish ??
        questionRecord.english ??
        questionRecord.meaning ??
        questionRecord.translation,
    ),
    sentenceZh: toText(questionRecord.sentenceZh ?? questionRecord.sentence),
    sentencePinyin: toText(
      questionRecord.sentencePinyin ?? questionRecord.contextPinyin,
    ),
    sentenceEnglish: toText(
      questionRecord.sentenceEn ??
        questionRecord.sentenceEnglish ??
        questionRecord.contextEn,
    ),
    correctChoiceId: toTrueFalseChoiceId(
      questionRecord.answer ??
        questionRecord.isTrue ??
        questionRecord.correctAnswer,
    ),
  };
}

function hasAnyQuestionText(question: SentenceTrueFalseQuestion): boolean {
  return Boolean(
    question.statementZh ||
    question.statementPinyin ||
    question.statementEnglish ||
    question.sentenceZh ||
    question.sentencePinyin ||
    question.sentenceEnglish,
  );
}

export function resolveSentenceTrueFalseQuestions(
  exercise: IExercise,
  idPrefix: string,
): SentenceTrueFalseQuestion[] {
  const payload = exercise as unknown as GenericRecord;

  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    const mapped: SentenceTrueFalseQuestion[] = [];

    payload.questions.forEach((entry, index) => {
      const question = toRecord(entry);
      if (!question) {
        return;
      }

      const parsed = toQuestion({
        exercise,
        questionRecord: question,
        index,
        idPrefix,
      });

      if (!hasAnyQuestionText(parsed)) {
        return;
      }

      mapped.push(parsed);
    });

    mapped.sort((left, right) => left.order - right.order);

    if (mapped.length > 0) {
      return mapped;
    }
  }

  const fallback = {
    id: `${exercise._id}-${idPrefix}-q-1`,
    order: 1,
    statementZh: toText(payload.statement ?? payload.question ?? payload.zh),
    statementPinyin: toText(payload.questionPinyin ?? payload.pinyin),
    statementEnglish: toText(
      payload.en ?? payload.questionEn ?? payload.meaning,
    ),
    sentenceZh: toText(payload.sentenceZh ?? payload.sentence),
    sentencePinyin: toText(payload.sentencePinyin),
    sentenceEnglish: toText(payload.sentenceEn ?? payload.sentenceEnglish),
    correctChoiceId: toTrueFalseChoiceId(
      payload.isTrue ?? payload.answer ?? payload.correctAnswer,
    ),
  } satisfies SentenceTrueFalseQuestion;

  return hasAnyQuestionText(fallback) ? [fallback] : [];
}

export function resolveSentenceTrueFalseExample(
  exercise: IExercise,
  fallbackQuestion: SentenceTrueFalseQuestion | undefined,
  idPrefix: string,
): {
  exampleQuestion?: SentenceTrueFalseQuestion;
  exampleAnswerChoiceId?: TrueFalseChoiceId;
} {
  const payload = exercise as unknown as GenericRecord;
  const exampleRecord = toRecord(payload.example);

  if (!exampleRecord) {
    return fallbackQuestion
      ? {
          exampleQuestion: {
            ...fallbackQuestion,
            id: `${exercise._id}-${idPrefix}-example`,
            order: 0,
          },
          exampleAnswerChoiceId: fallbackQuestion.correctChoiceId,
        }
      : {};
  }

  const parsed = toQuestion({
    exercise,
    questionRecord: exampleRecord,
    index: 0,
    idPrefix,
  });

  if (!hasAnyQuestionText(parsed) && fallbackQuestion) {
    return {
      exampleQuestion: {
        ...fallbackQuestion,
        id: `${exercise._id}-${idPrefix}-example`,
        order: 0,
      },
      exampleAnswerChoiceId: fallbackQuestion.correctChoiceId,
    };
  }

  return {
    exampleQuestion: {
      ...parsed,
      id: `${exercise._id}-${idPrefix}-example`,
    },
    exampleAnswerChoiceId: parsed.correctChoiceId,
  };
}
