import type { ExerciseType } from "@repo/types";
import { toNumberValue, toOrderLetter } from "./helpers";
import type {
  BankOptionsExampleDraft,
  CanonicalOptionDraft,
  ChooseRightAnswersPassageDraft,
  ChooseRightAnswersPassageExampleDraft,
  PictureChoiceExampleDraft,
  PictureChoiceQuestionDraft,
  PictureToSentenceExampleDraft,
  PictureToSentenceQuestionDraft,
  PictureDraft,
  QuestionWithAnswerDraft,
  QuestionWithOptionsExampleDraft,
  QuestionWithOptionsDraft,
  RearrangeExampleDraft,
  RearrangeQuestionDraft,
  TrueFalsePictureExampleDraft,
  TrueFalsePictureQuestionDraft,
  TrueFalseSentenceExampleDraft,
  TrueFalseSentenceQuestionDraft,
} from "./types";

const ANSWER_ORDER_VALUES = new Set(["A", "B", "C", "D", "E", "F"]);

type NormalizedOption = {
  zh: string;
  en: string;
  order: string;
  pinyin?: string;
};

function isPresentExample<T>(value: T | null): value is T {
  return value !== null;
}

type BuildExercisePayloadFromDraftArgs = {
  basePayload: Record<string, unknown>;
  type: ExerciseType;
  includePassageFields: boolean;
  useQuestionPinyinField: boolean;
  supportsChooseRightAnswersPassages: boolean;
  supportsQuestionOptions: boolean;
  supportsBankOptions: boolean;
  supportsPictureChoice: boolean;
  supportsPictureToSentence: boolean;
  supportsTrueFalsePicture: boolean;
  supportsTrueFalseSentence: boolean;
  supportsRearrange: boolean;
  chooseRightAnswerPassages: ChooseRightAnswersPassageDraft[];
  chooseRightAnswerPassageExamples: ChooseRightAnswersPassageExampleDraft[];
  questionsWithOptions: QuestionWithOptionsDraft[];
  questionOptionsExamples: QuestionWithOptionsExampleDraft[];
  optionBank: CanonicalOptionDraft[];
  questionsWithAnswers: QuestionWithAnswerDraft[];
  bankOptionsExamples: BankOptionsExampleDraft[];
  pictures: PictureDraft[];
  pictureChoiceQuestions: PictureChoiceQuestionDraft[];
  pictureChoiceExamples: PictureChoiceExampleDraft[];
  pictureToSentenceQuestions: PictureToSentenceQuestionDraft[];
  pictureToSentenceExamples: PictureToSentenceExampleDraft[];
  trueFalsePictureQuestions: TrueFalsePictureQuestionDraft[];
  trueFalsePictureExamples: TrueFalsePictureExampleDraft[];
  trueFalseSentenceQuestions: TrueFalseSentenceQuestionDraft[];
  trueFalseSentenceExamples: TrueFalseSentenceExampleDraft[];
  rearrangeQuestions: RearrangeQuestionDraft[];
  rearrangeExamples: RearrangeExampleDraft[];
};

export function buildExercisePayloadFromDraft({
  basePayload,
  type,
  includePassageFields,
  useQuestionPinyinField,
  supportsChooseRightAnswersPassages,
  supportsQuestionOptions,
  supportsBankOptions,
  supportsPictureChoice,
  supportsPictureToSentence,
  supportsTrueFalsePicture,
  supportsTrueFalseSentence,
  supportsRearrange,
  chooseRightAnswerPassages,
  chooseRightAnswerPassageExamples,
  questionsWithOptions,
  questionOptionsExamples,
  optionBank,
  questionsWithAnswers,
  bankOptionsExamples,
  pictures,
  pictureChoiceQuestions,
  pictureChoiceExamples,
  pictureToSentenceQuestions,
  pictureToSentenceExamples,
  trueFalsePictureQuestions,
  trueFalsePictureExamples,
  trueFalseSentenceQuestions,
  trueFalseSentenceExamples,
  rearrangeQuestions,
  rearrangeExamples,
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

    delete payload.example;
    payload.examples = normalizedExamples;
  };

  if (supportsChooseRightAnswersPassages) {
    const normalizeOption = (
      option: CanonicalOptionDraft,
      optionIndex: number,
    ): NormalizedOption => {
      const normalizedOption: NormalizedOption = {
        zh: option.zh.trim(),
        en: option.en.trim(),
        order: option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
      };

      const optionPinyin = option.pinyin.trim();
      if (optionPinyin) {
        normalizedOption.pinyin = optionPinyin;
      }

      return normalizedOption;
    };

    const normalizePassage = (
      passage: ChooseRightAnswersPassageDraft,
    ): Record<string, unknown> => {
      const passageZh = passage.passageZh.trim();
      const passageEn = passage.passageEn.trim();
      const passagePinyin = passage.passagePinyin.trim();

      const questions = passage.questions.map((question, questionIndex) => {
        const normalizedOptions = question.options.map((option, optionIndex) =>
          normalizeOption(option, optionIndex),
        );

        const normalizedQuestion: Record<string, unknown> = {
          zh: question.zh.trim(),
          en: question.en.trim(),
          order: toNumberValue(question.order, questionIndex + 1),
          options: normalizedOptions,
          answer:
            question.answer.trim().toUpperCase() ||
            normalizedOptions[0]?.order ||
            "A",
        };

        const questionPinyin = question.questionPinyin.trim();
        if (questionPinyin) {
          normalizedQuestion.questionPinyin = questionPinyin;
        }

        return normalizedQuestion;
      });

      const normalizedPassage: Record<string, unknown> = {
        order: toNumberValue(passage.order, 0),
        passageZh,
        passageEn,
        questions,
      };

      if (passagePinyin) {
        normalizedPassage.passagePinyin = passagePinyin;
      }

      return normalizedPassage;
    };

    payload.questions = chooseRightAnswerPassages.map(normalizePassage);

    const normalizedExamples = chooseRightAnswerPassageExamples
      .map(normalizePassage)
      .filter((example) => {
        const questions = Array.isArray(example.questions)
          ? example.questions
          : [];

        return (
          Boolean(String(example.passageZh ?? "").trim()) &&
          Boolean(String(example.passageEn ?? "").trim()) &&
          questions.length > 0
        );
      });
    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else {
      const firstQuestion =
        Array.isArray(payload.questions) && payload.questions[0]
          ? { ...(payload.questions[0] as Record<string, unknown>), order: 0 }
          : null;

      setExamples(firstQuestion ? [firstQuestion] : []);
    }
  }

  if (supportsQuestionOptions) {
    const normalizedQuestions = questionsWithOptions.map(
      (question, questionIndex) => {
        const normalizedOptions = question.options.map(
          (option, optionIndex) => {
            const normalizedOption: Record<string, unknown> = {
              zh: option.zh.trim(),
              en: option.en.trim(),
              order:
                option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
            };

            const optionPinyin = option.pinyin.trim();
            if (optionPinyin) {
              normalizedOption.pinyin = optionPinyin;
            }

            return normalizedOption;
          },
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

        const questionPinyin = useQuestionPinyinField
          ? question.questionPinyin.trim()
          : question.pinyin.trim();
        if (questionPinyin) {
          nextQuestion[useQuestionPinyinField ? "questionPinyin" : "pinyin"] =
            questionPinyin;
        }

        if (includePassageFields) {
          const passageZh = question.passageZh.trim();
          const passageEn = question.passageEn.trim();
          const passagePinyin = question.passagePinyin.trim();

          if (passageZh) {
            nextQuestion.passageZh = passageZh;
          }
          if (passageEn) {
            nextQuestion.passageEn = passageEn;
          }
          if (passagePinyin) {
            nextQuestion.passagePinyin = passagePinyin;
          }
        }

        return nextQuestion;
      },
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = questionOptionsExamples
      .map((exampleDraft, exampleIndex) => {
        const normalizedExampleOptions = exampleDraft.options.map(
          (option, optionIndex) => {
            const normalizedOption: Record<string, unknown> = {
              zh: option.zh.trim(),
              en: option.en.trim(),
              order:
                option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
            };

            const optionPinyin = option.pinyin.trim();
            if (optionPinyin) {
              normalizedOption.pinyin = optionPinyin;
            }

            return normalizedOption;
          },
        );

        const exampleZh = exampleDraft.zh.trim();
        const exampleEn = exampleDraft.en.trim();
        const examplePassageZh = exampleDraft.passageZh.trim();
        const examplePassageEn = exampleDraft.passageEn.trim();
        const examplePassagePinyin = exampleDraft.passagePinyin.trim();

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

        const exampleQuestionPinyin = useQuestionPinyinField
          ? exampleDraft.questionPinyin.trim()
          : exampleDraft.pinyin.trim();
        if (exampleQuestionPinyin) {
          configuredExample[
            useQuestionPinyinField ? "questionPinyin" : "pinyin"
          ] = exampleQuestionPinyin;
        }

        if (includePassageFields) {
          if (examplePassageZh) {
            configuredExample.passageZh = examplePassageZh;
          }
          if (examplePassageEn) {
            configuredExample.passageEn = examplePassageEn;
          }
          if (examplePassagePinyin) {
            configuredExample.passagePinyin = examplePassagePinyin;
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
    const normalizedOptionBank: NormalizedOption[] = optionBank.map(
      (option, optionIndex) => {
        const normalizedOption: NormalizedOption = {
          zh: option.zh.trim(),
          en: option.en.trim(),
          order:
            option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
        };

        const optionPinyin = option.pinyin.trim();
        if (optionPinyin) {
          normalizedOption.pinyin = optionPinyin;
        }

        return normalizedOption;
      },
    );
    payload.options = normalizedOptionBank;

    const defaultBankAnswer =
      normalizedOptionBank
        .map((option) => option.order.trim().toUpperCase())
        .find((order) => ANSWER_ORDER_VALUES.has(order)) ?? "A";

    const normalizedQuestions = questionsWithAnswers.map(
      (question, questionIndex) => {
        const normalizedQuestion: Record<string, unknown> = {
          zh: question.zh.trim(),
          en: question.en.trim(),
          order: toNumberValue(question.order, questionIndex + 1),
          answer: question.answer.trim().toUpperCase() || defaultBankAnswer,
        };

        const questionPinyin = question.pinyin.trim();
        if (questionPinyin) {
          normalizedQuestion.pinyin = questionPinyin;
        }

        return normalizedQuestion;
      },
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = bankOptionsExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample: Record<string, unknown> = {
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          answer: exampleDraft.answer.trim().toUpperCase() || defaultBankAnswer,
        };

        const examplePinyin = exampleDraft.pinyin.trim();
        if (examplePinyin) {
          configuredExample.pinyin = examplePinyin;
        }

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
      (question, questionIndex) => {
        const normalizedQuestion: Record<string, unknown> = {
          zh: question.zh.trim(),
          en: question.en.trim(),
          order: toNumberValue(question.order, questionIndex + 1),
          answer: question.answer.trim().toUpperCase(),
        };

        const questionPinyin = question.pinyin.trim();
        if (questionPinyin) {
          normalizedQuestion.pinyin = questionPinyin;
        }

        return normalizedQuestion;
      },
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = pictureChoiceExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample: Record<string, unknown> = {
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          answer: exampleDraft.answer.trim().toUpperCase() || "A",
        };

        const examplePinyin = exampleDraft.pinyin.trim();
        if (examplePinyin) {
          configuredExample.pinyin = examplePinyin;
        }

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

  if (supportsPictureToSentence) {
    const normalizePictureToSentenceQuestion = (
      question: PictureToSentenceQuestionDraft,
      fallbackOrder: number,
    ) => {
      const sentenceZh = question.sentenceZh.trim();
      const sentenceEn = question.sentenceEn.trim();
      const sentencePinyin = question.sentencePinyin.trim();
      const wordPinyin = question.word.pinyin.trim();

      const normalizedWord: Record<string, unknown> = {
        zh: question.word.zh.trim(),
        en: question.word.en.trim(),
      };

      if (wordPinyin) {
        normalizedWord.pinyin = wordPinyin;
      }

      const normalizedQuestion: Record<string, unknown> = {
        order: toNumberValue(question.order, fallbackOrder),
        picture: question.picture.trim(),
        word: normalizedWord,
        sentenceZh,
        sentenceEn,
      };

      if (sentencePinyin) {
        normalizedQuestion.sentencePinyin = sentencePinyin;
      }

      return normalizedQuestion;
    };

    const normalizedQuestions = pictureToSentenceQuestions.map(
      (question, questionIndex) =>
        normalizePictureToSentenceQuestion(question, questionIndex + 1),
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = pictureToSentenceExamples
      .map((example, exampleIndex) =>
        normalizePictureToSentenceQuestion(example, exampleIndex),
      )
      .filter((example) => {
        const word =
          example.word && typeof example.word === "object"
            ? (example.word as Record<string, unknown>)
            : null;
        const picture = String(example.picture ?? "").trim();
        const sentenceZh = String(example.sentenceZh ?? "").trim();

        return (
          Boolean(picture) &&
          Boolean(sentenceZh) &&
          Boolean(String(word?.zh ?? "").trim())
        );
      });

    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else if (normalizedQuestions[0]) {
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

  if (supportsTrueFalsePicture) {
    const normalizedQuestions = trueFalsePictureQuestions.map(
      (question, questionIndex) => {
        const normalizedQuestion: Record<string, unknown> = {
          zh: question.zh.trim(),
          en: question.en.trim(),
          order: toNumberValue(question.order, questionIndex + 1),
          picture: question.picture.trim(),
          answer: Boolean(question.answer),
        };

        const questionPinyin = question.pinyin.trim();
        if (questionPinyin) {
          normalizedQuestion.pinyin = questionPinyin;
        }

        return normalizedQuestion;
      },
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = trueFalsePictureExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample: Record<string, unknown> = {
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          picture: exampleDraft.picture.trim(),
          answer: Boolean(exampleDraft.answer),
        };

        const examplePinyin = exampleDraft.pinyin.trim();
        if (examplePinyin) {
          configuredExample.pinyin = examplePinyin;
        }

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

        const questionPinyin = question.pinyin.trim();
        if (questionPinyin) {
          nextQuestion.pinyin = questionPinyin;
        }

        const sentencePinyin = question.sentencePinyin.trim();
        if (sentencePinyin) {
          nextQuestion.sentencePinyin = sentencePinyin;
        }

        return nextQuestion;
      },
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = trueFalseSentenceExamples
      .map((exampleDraft, exampleIndex) => {
        const configuredExample: Record<string, unknown> = {
          sentenceZh: exampleDraft.sentenceZh.trim(),
          sentenceEn: exampleDraft.sentenceEn.trim(),
          zh: exampleDraft.zh.trim(),
          en: exampleDraft.en.trim(),
          order: toNumberValue(exampleDraft.order, exampleIndex),
          answer: Boolean(exampleDraft.answer),
        };

        const examplePinyin = exampleDraft.pinyin.trim();
        if (examplePinyin) {
          configuredExample.pinyin = examplePinyin;
        }

        const exampleSentencePinyin = exampleDraft.sentencePinyin.trim();
        if (exampleSentencePinyin) {
          configuredExample.sentencePinyin = exampleSentencePinyin;
        }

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
    const toOrderLetters = (value: number) => {
      let normalized = Math.max(1, Math.trunc(value));
      let result = "";

      while (normalized > 0) {
        const offset = (normalized - 1) % 26;
        result = String.fromCharCode(65 + offset) + result;
        normalized = Math.floor((normalized - 1) / 26);
      }

      return result;
    };

    const toOrderLabel = (value: unknown, fallbackOrder: number) => {
      if (typeof value === "string") {
        const normalized = value.trim().toUpperCase();
        if (/^[A-Z]+$/.test(normalized)) {
          return normalized;
        }
      }

      const numeric = toNumberValue(value, fallbackOrder);
      return toOrderLetters(Math.max(1, Math.trunc(numeric)));
    };

    const parseAnswerSequence = (value: string) => {
      const normalized = value.trim().toUpperCase();
      if (!normalized) {
        return [] as string[];
      }

      if (/^[A-Z]+$/.test(normalized)) {
        return Array.from(normalized);
      }

      return normalized
        .split(/[\s,\/\-|>]+/)
        .map((entry) => entry.replace(/[^A-Z]/g, ""))
        .filter((entry) => entry.length > 0);
    };

    const toOrderRank = (label: string) => {
      let result = 0;
      for (const char of label) {
        result = result * 26 + (char.charCodeAt(0) - 64);
      }

      return result;
    };

    const normalizeRearrangeQuestion = (
      question: RearrangeQuestionDraft,
      fallbackOrder: number,
    ) => {
      const normalizedParts = question.words.map((word, wordIndex) => {
        const normalizedOrder =
          type === "rearrange-sentences"
            ? toOrderLabel(word.order, wordIndex + 1)
            : toNumberValue(word.order, wordIndex + 1);

        const normalizedWord: Record<string, unknown> = {
          zh: word.zh.trim(),
          en: word.en.trim(),
          order: normalizedOrder,
        };

        const wordPinyin = word.pinyin.trim();
        if (wordPinyin) {
          normalizedWord.pinyin = wordPinyin;
        }

        return normalizedWord;
      });

      const normalizedQuestion: Record<string, unknown> = {
        order: toNumberValue(question.order, fallbackOrder),
      };

      if (type === "rearrange-sentences") {
        const fallbackAnswerOrder = normalizedParts
          .map((part, partIndex) => toOrderLabel(part.order, partIndex + 1))
          .sort((left, right) => toOrderRank(left) - toOrderRank(right));

        const configuredTokens = parseAnswerSequence(question.answerOrder);
        const seen = new Set<string>();
        const validConfiguredOrder =
          configuredTokens.length === fallbackAnswerOrder.length &&
          configuredTokens.every((token) => {
            if (!fallbackAnswerOrder.includes(token)) {
              return false;
            }

            if (seen.has(token)) {
              return false;
            }

            seen.add(token);
            return true;
          });

        const resolvedAnswerOrder = validConfiguredOrder
          ? configuredTokens
          : fallbackAnswerOrder;

        normalizedQuestion.sentences = normalizedParts;
        normalizedQuestion.answerOrder = resolvedAnswerOrder;
        normalizedQuestion.answerSequence = resolvedAnswerOrder.join("");
      } else {
        normalizedQuestion.words = normalizedParts;

        const sentenceZh = question.sentenceZh.trim();
        if (sentenceZh) {
          normalizedQuestion.sentenceZh = sentenceZh;
        }

        const sentenceEn = question.sentenceEn.trim();
        if (sentenceEn) {
          normalizedQuestion.sentenceEn = sentenceEn;
        }

        const sentencePinyin = question.sentencePinyin.trim();
        if (sentencePinyin) {
          normalizedQuestion.sentencePinyin = sentencePinyin;
        }
      }

      return normalizedQuestion;
    };

    const normalizedQuestions = rearrangeQuestions.map(
      (question, questionIndex) =>
        normalizeRearrangeQuestion(question, questionIndex + 1),
    );

    payload.questions = normalizedQuestions;

    const normalizedExamples = rearrangeExamples
      .map((example, exampleIndex) =>
        normalizeRearrangeQuestion(example, exampleIndex),
      )
      .filter((example) => {
        const parts =
          type === "rearrange-sentences" ? example.sentences : example.words;

        return Array.isArray(parts) && parts.length >= 2;
      });

    if (normalizedExamples.length > 0) {
      setExamples(normalizedExamples);
    } else if (normalizedQuestions[0]) {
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
