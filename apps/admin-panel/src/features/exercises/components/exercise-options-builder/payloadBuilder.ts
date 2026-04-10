import type { ExerciseType } from "@repo/types";
import { toNumberValue, toOrderLetter } from "./helpers";
import type {
  BankOptionsExampleDraft,
  CanonicalOptionDraft,
  PictureChoiceExampleDraft,
  PictureChoiceQuestionDraft,
  PictureDraft,
  QuestionWithAnswerDraft,
  QuestionWithOptionsExampleDraft,
  QuestionWithOptionsDraft,
  RearrangeQuestionDraft,
  TrueFalsePictureExampleDraft,
  TrueFalsePictureQuestionDraft,
  TrueFalseSentenceExampleDraft,
  TrueFalseSentenceQuestionDraft,
} from "./types";

const ANSWER_ORDER_VALUES = new Set(["A", "B", "C", "D", "E", "F"]);

function isPresentExample<T>(value: T | null): value is T {
  return value !== null;
}

type BuildExercisePayloadFromDraftArgs = {
  basePayload: Record<string, unknown>;
  type: ExerciseType;
  includePassageFields: boolean;
  supportsQuestionOptions: boolean;
  supportsBankOptions: boolean;
  supportsPictureChoice: boolean;
  supportsTrueFalsePicture: boolean;
  supportsTrueFalseSentence: boolean;
  supportsRearrange: boolean;
  questionsWithOptions: QuestionWithOptionsDraft[];
  questionOptionsExamples: QuestionWithOptionsExampleDraft[];
  optionBank: CanonicalOptionDraft[];
  questionsWithAnswers: QuestionWithAnswerDraft[];
  bankOptionsExamples: BankOptionsExampleDraft[];
  pictures: PictureDraft[];
  pictureChoiceQuestions: PictureChoiceQuestionDraft[];
  pictureChoiceExamples: PictureChoiceExampleDraft[];
  trueFalsePictureQuestions: TrueFalsePictureQuestionDraft[];
  trueFalsePictureExamples: TrueFalsePictureExampleDraft[];
  trueFalseSentenceQuestions: TrueFalseSentenceQuestionDraft[];
  trueFalseSentenceExamples: TrueFalseSentenceExampleDraft[];
  rearrangeQuestions: RearrangeQuestionDraft[];
};

export function buildExercisePayloadFromDraft({
  basePayload,
  type,
  includePassageFields,
  supportsQuestionOptions,
  supportsBankOptions,
  supportsPictureChoice,
  supportsTrueFalsePicture,
  supportsTrueFalseSentence,
  supportsRearrange,
  questionsWithOptions,
  questionOptionsExamples,
  optionBank,
  questionsWithAnswers,
  bankOptionsExamples,
  pictures,
  pictureChoiceQuestions,
  pictureChoiceExamples,
  trueFalsePictureQuestions,
  trueFalsePictureExamples,
  trueFalseSentenceQuestions,
  trueFalseSentenceExamples,
  rearrangeQuestions,
}: BuildExercisePayloadFromDraftArgs) {
  const payload: Record<string, unknown> = {
    ...basePayload,
  };

  const setExamples = (examples: Record<string, unknown>[]) => {
    const normalizedExamples = examples
      .filter((example) => Object.keys(example).length > 0)
      .map((example, index) => ({
        ...example,
        order: toNumberValue(example.order, index),
      }));

    if (normalizedExamples.length === 0) {
      delete payload.example;
      delete payload.examples;
      return;
    }

    delete payload.example;
    payload.examples = normalizedExamples;
  };

  if (supportsQuestionOptions) {
    const normalizedQuestions = questionsWithOptions.map(
      (question, questionIndex) => {
        const normalizedOptions = question.options.map(
          (option, optionIndex) => ({
            zh: option.zh.trim(),
            en: option.en.trim(),
            order:
              option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
          }),
        );

        const nextQuestion: Record<string, unknown> = {
          zh: question.zh.trim(),
          en: question.en.trim(),
          order: toNumberValue(question.order, questionIndex + 1),
          options: normalizedOptions,
          answer:
            question.answer.trim().toUpperCase() ||
            normalizedOptions[0]?.order ||
            "A",
        };

        if (includePassageFields) {
          const passageZh = question.passageZh.trim();
          const passageEn = question.passageEn.trim();

          if (passageZh) {
            nextQuestion.passageZh = passageZh;
          }
          if (passageEn) {
            nextQuestion.passageEn = passageEn;
          }
        }

        return nextQuestion;
      },
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = questionOptionsExamples
      .map((exampleDraft, exampleIndex) => {
        const normalizedExampleOptions = exampleDraft.options.map(
          (option, optionIndex) => ({
            zh: option.zh.trim(),
            en: option.en.trim(),
            order:
              option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
          }),
        );

        const exampleZh = exampleDraft.zh.trim();
        const exampleEn = exampleDraft.en.trim();
        const examplePassageZh = exampleDraft.passageZh.trim();
        const examplePassageEn = exampleDraft.passageEn.trim();

        const configuredExample: Record<string, unknown> = {
          zh: exampleZh,
          en: exampleEn,
          order: toNumberValue(exampleDraft.order, exampleIndex),
          options: normalizedExampleOptions,
          answer:
            exampleDraft.answer.trim().toUpperCase() ||
            normalizedExampleOptions[0]?.order ||
            "A",
        };

        if (includePassageFields) {
          if (examplePassageZh) {
            configuredExample.passageZh = examplePassageZh;
          }
          if (examplePassageEn) {
            configuredExample.passageEn = examplePassageEn;
          }
        }

        const hasConfiguredExample = Boolean(
          exampleZh &&
          exampleEn &&
          normalizedExampleOptions.length >= 2 &&
          (!includePassageFields || (examplePassageZh && examplePassageEn)),
        );

        return hasConfiguredExample ? configuredExample : null;
      })
      .filter(isPresentExample);

    const fallbackExample = normalizedQuestions[0]
      ? {
          ...normalizedQuestions[0],
          order: 0,
        }
      : null;

    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else if (fallbackExample) {
      setExamples([fallbackExample]);
    } else {
      setExamples([]);
    }
  }

  if (supportsBankOptions) {
    const normalizedOptionBank = optionBank.map((option, optionIndex) => ({
      zh: option.zh.trim(),
      en: option.en.trim(),
      order: option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
    }));
    payload.options = normalizedOptionBank;

    const defaultBankAnswer =
      normalizedOptionBank
        .map((option) => option.order.trim().toUpperCase())
        .find((order) => ANSWER_ORDER_VALUES.has(order)) ?? "A";

    const normalizedQuestions = questionsWithAnswers.map(
      (question, questionIndex) => ({
        zh: question.zh.trim(),
        en: question.en.trim(),
        order: toNumberValue(question.order, questionIndex + 1),
        answer: question.answer.trim().toUpperCase() || defaultBankAnswer,
      }),
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = bankOptionsExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample = {
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          answer: exampleDraft.answer.trim().toUpperCase() || defaultBankAnswer,
        };

        const hasConfiguredExample = Boolean(
          configuredExample.zh && configuredExample.en,
        );

        if (!hasConfiguredExample) {
          return null;
        }

        return type === "match-sentences"
          ? {
              ...configuredExample,
              options: normalizedOptionBank,
            }
          : configuredExample;
      })
      .filter(isPresentExample);

    const fallbackExample = normalizedQuestions[0]
      ? {
          ...normalizedQuestions[0],
          order: 0,
        }
      : null;

    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else if (fallbackExample) {
      setExamples([
        type === "match-sentences"
          ? {
              ...fallbackExample,
              options: normalizedOptionBank,
            }
          : fallbackExample,
      ]);
    } else {
      setExamples([]);
    }
  }

  if (supportsPictureChoice) {
    payload.pictures = pictures.map((picture, pictureIndex) => ({
      url: picture.url.trim(),
      order: picture.order.trim().toUpperCase() || toOrderLetter(pictureIndex),
    }));

    const normalizedQuestions = pictureChoiceQuestions.map(
      (question, questionIndex) => ({
        zh: question.zh.trim(),
        en: question.en.trim(),
        order: toNumberValue(question.order, questionIndex + 1),
        answer: question.answer.trim().toUpperCase(),
      }),
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = pictureChoiceExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample = {
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          answer: exampleDraft.answer.trim().toUpperCase() || "A",
        };

        const hasConfiguredExample = Boolean(
          configuredExample.zh && configuredExample.en,
        );

        return hasConfiguredExample ? configuredExample : null;
      })
      .filter(isPresentExample);

    const fallbackExample = normalizedQuestions[0]
      ? {
          ...normalizedQuestions[0],
          order: 0,
        }
      : null;

    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else if (fallbackExample) {
      setExamples([fallbackExample]);
    } else {
      setExamples([]);
    }
  }

  if (supportsTrueFalsePicture) {
    const normalizedQuestions = trueFalsePictureQuestions.map(
      (question, questionIndex) => ({
        zh: question.zh.trim(),
        en: question.en.trim(),
        order: toNumberValue(question.order, questionIndex + 1),
        picture: question.picture.trim(),
        answer: Boolean(question.answer),
      }),
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = trueFalsePictureExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample = {
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          picture: exampleDraft.picture.trim(),
          answer: Boolean(exampleDraft.answer),
        };

        const hasConfiguredExample = Boolean(
          configuredExample.zh && configuredExample.en,
        );

        return hasConfiguredExample ? configuredExample : null;
      })
      .filter(isPresentExample);

    const fallbackExample = normalizedQuestions[0]
      ? {
          ...normalizedQuestions[0],
          order: 0,
        }
      : null;

    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else if (fallbackExample) {
      setExamples([fallbackExample]);
    } else {
      setExamples([]);
    }
  }

  if (supportsTrueFalseSentence) {
    const normalizedQuestions = trueFalseSentenceQuestions.map(
      (question, questionIndex) => {
        const nextQuestion: Record<string, unknown> = {
          sentenceZh: question.sentenceZh.trim(),
          sentenceEn: question.sentenceEn.trim(),
          zh: question.zh.trim(),
          en: question.en.trim(),
          order: toNumberValue(question.order, questionIndex + 1),
          answer: Boolean(question.answer),
        };

        return nextQuestion;
      },
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = trueFalseSentenceExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample = {
          sentenceZh: exampleDraft.sentenceZh.trim(),
          sentenceEn: exampleDraft.sentenceEn.trim(),
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          answer: Boolean(exampleDraft.answer),
        };

        const hasConfiguredExample = Boolean(
          configuredExample.sentenceZh &&
          configuredExample.sentenceEn &&
          configuredExample.zh &&
          configuredExample.en,
        );

        return hasConfiguredExample ? configuredExample : null;
      })
      .filter(isPresentExample);

    const fallbackExample = normalizedQuestions[0]
      ? {
          ...normalizedQuestions[0],
          order: 0,
        }
      : null;

    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else if (fallbackExample) {
      setExamples([fallbackExample]);
    } else {
      setExamples([]);
    }
  }

  if (supportsRearrange) {
    const normalizedQuestions = rearrangeQuestions.map(
      (question, questionIndex) => ({
        order: toNumberValue(question.order, questionIndex + 1),
        sentenceZh: question.sentenceZh.trim(),
        sentenceEn: question.sentenceEn.trim(),
        words: question.words.map((word, wordIndex) => ({
          zh: word.zh.trim(),
          en: word.en.trim(),
          order: toNumberValue(word.order, wordIndex + 1),
        })),
      }),
    );

    payload.questions = normalizedQuestions;

    if (normalizedQuestions[0]) {
      setExamples([
        {
          ...normalizedQuestions[0],
          order: 0,
        },
      ]);
    } else {
      setExamples([]);
    }
  }

  return payload;
}
