import type { IExercise } from "@repo/types";
import {
  toChoiceId,
  toPositiveOrder,
  toRecord,
  toText,
  type GenericRecord,
} from "./shared";

export type PictureChoiceOption = {
  id: string;
  imageUrl?: string;
  label: string;
  textPinyin?: string;
  textEnglish?: string;
};

export type PictureChoiceQuestion = {
  id: string;
  order: number;
  promptZh?: string;
  promptPinyin?: string;
  promptEnglish?: string;
  correctOptionId?: string;
};

function sortByChoiceId(left: PictureChoiceOption, right: PictureChoiceOption) {
  return left.id.localeCompare(right.id);
}

function toQuestion(
  exercise: IExercise,
  questionRecord: GenericRecord,
  index: number,
): PictureChoiceQuestion {
  const order = toPositiveOrder(questionRecord.order, index + 1);

  return {
    id: `${exercise._id}-picture-choice-q-${order}-${index + 1}`,
    order,
    promptZh: toText(
      questionRecord.zh ??
        questionRecord.question ??
        questionRecord.statement ??
        questionRecord.questionZh,
    ),
    promptPinyin: toText(
      questionRecord.questionPinyin ??
        questionRecord.sentencePinyin ??
        questionRecord.pinyin,
    ),
    promptEnglish: toText(
      questionRecord.en ??
        questionRecord.meaning ??
        questionRecord.translation ??
        questionRecord.questionEn ??
        questionRecord.sentenceEn,
    ),
    correctOptionId: toChoiceId(
      questionRecord.answer ??
        questionRecord.correctOptionId ??
        questionRecord.correctAnswer,
    ),
  };
}

export function resolvePictureChoiceOptions(
  exercise: IExercise,
): PictureChoiceOption[] {
  const payload = exercise as unknown as GenericRecord;
  const byId = new Map<string, PictureChoiceOption>();

  if (Array.isArray(payload.options)) {
    for (const optionEntry of payload.options) {
      if (typeof optionEntry === "string") {
        const id = toChoiceId(optionEntry);
        if (id && !byId.has(id)) {
          byId.set(id, { id, label: `Option ${id}` });
        }
        continue;
      }

      const option = toRecord(optionEntry);
      if (!option) {
        continue;
      }

      const id = toChoiceId(option.id ?? option.order);
      if (!id || byId.has(id)) {
        continue;
      }

      byId.set(id, {
        id,
        imageUrl: toText(option.imageUrl ?? option.url),
        label: toText(option.text ?? option.zh ?? option.en) ?? `Option ${id}`,
        textPinyin: toText(option.textPinyin ?? option.pinyin),
        textEnglish: toText(
          option.en ?? option.textEn ?? option.textEnglish ?? option.english,
        ),
      });
    }
  }

  if (byId.size === 0 && Array.isArray(payload.pictures)) {
    for (const pictureEntry of payload.pictures) {
      const picture = toRecord(pictureEntry);
      if (!picture) {
        continue;
      }

      const id = toChoiceId(picture.order);
      if (!id || byId.has(id)) {
        continue;
      }

      byId.set(id, {
        id,
        imageUrl: toText(picture.url ?? picture.imageUrl),
        label: `Option ${id}`,
      });
    }
  }

  return Array.from(byId.values()).sort(sortByChoiceId);
}

export function resolvePictureChoiceQuestions(
  exercise: IExercise,
): PictureChoiceQuestion[] {
  const payload = exercise as unknown as GenericRecord;

  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    const questions: PictureChoiceQuestion[] = [];

    payload.questions.forEach((questionEntry, index) => {
      const question = toRecord(questionEntry);
      if (!question) {
        return;
      }

      questions.push(toQuestion(exercise, question, index));
    });

    questions.sort((a, b) => a.order - b.order);

    if (questions.length > 0) {
      return questions;
    }
  }

  const example = toRecord(payload.example);

  return [
    {
      id: `${exercise._id}-picture-choice-q-1`,
      order: 1,
      promptZh: toText(payload.question ?? example?.zh),
      promptPinyin: toText(
        example?.questionPinyin ?? example?.sentencePinyin ?? example?.pinyin,
      ),
      promptEnglish: toText(example?.en),
      correctOptionId: toChoiceId(payload.correctOptionId ?? example?.answer),
    },
  ];
}

export function resolvePictureChoiceExample(
  exercise: IExercise,
  fallbackQuestion?: PictureChoiceQuestion,
  idSuffix = "picture-choice",
): {
  exampleQuestion?: PictureChoiceQuestion;
  exampleAnswerOptionId?: string;
} {
  const payload = exercise as unknown as GenericRecord;
  const exampleRecord = toRecord(payload.example);

  if (!exampleRecord) {
    if (!fallbackQuestion) {
      return {};
    }

    return {
      exampleQuestion: {
        ...fallbackQuestion,
        id: `${exercise._id}-${idSuffix}-example`,
        order: 0,
      },
      exampleAnswerOptionId: fallbackQuestion.correctOptionId,
    };
  }

  const parsed = toQuestion(exercise, exampleRecord, 0);

  return {
    exampleQuestion: {
      ...parsed,
      id: `${exercise._id}-${idSuffix}-example`,
      order: 0,
    },
    exampleAnswerOptionId: parsed.correctOptionId,
  };
}
