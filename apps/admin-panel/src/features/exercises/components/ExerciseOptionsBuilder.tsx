import { useEffect, useMemo, useRef, useState } from "react";
import type { ExerciseType } from "@repo/types";
import {
  formatPayloadValidationErrors,
  validateExercisePayload,
} from "@/features/exercises/payloadValidation";
import {
  parseJsonObject,
  stringifyPrettyJson,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import {
  BANK_OPTIONS_TYPES,
  PICTURE_CHOICE_TYPES,
  QUESTION_OPTIONS_TYPES,
  REARRANGE_TYPES,
  TRUE_FALSE_PICTURE_TYPES,
  TRUE_FALSE_SENTENCE_TYPES,
} from "./exercise-options-builder/constants";
import {
  createDefaultCanonicalOption,
  createDefaultPicture,
  createDefaultPictureChoiceQuestion,
  createDefaultQuestionWithAnswer,
  createDefaultQuestionWithOptions,
  createDefaultRearrangeQuestion,
  createDefaultTrueFalsePictureQuestion,
  createDefaultTrueFalseSentenceQuestion,
  readOptionBank,
  readPictureChoiceQuestions,
  readPictures,
  readQuestionsWithAnswers,
  readQuestionsWithOptions,
  readRearrangeQuestions,
  readTrueFalsePictureQuestions,
  readTrueFalseSentenceQuestions,
  toNumberValue,
  toOrderLetter,
} from "./exercise-options-builder/helpers";
import type {
  CanonicalOptionDraft,
  PictureChoiceQuestionDraft,
  PictureDraft,
  QuestionWithAnswerDraft,
  QuestionWithOptionsDraft,
  RearrangeQuestionDraft,
  TrueFalsePictureQuestionDraft,
  TrueFalseSentenceQuestionDraft,
} from "./exercise-options-builder/types";
import { BankOptionsSection } from "./exercise-options-builder/BankOptionsSection";
import { PictureChoiceSection } from "./exercise-options-builder/PictureChoiceSection";
import { QuestionOptionsSection } from "./exercise-options-builder/QuestionOptionsSection";
import { RearrangeSection } from "./exercise-options-builder/RearrangeSection";
import { TrueFalsePictureSection } from "./exercise-options-builder/TrueFalsePictureSection";
import { TrueFalseSentenceSection } from "./exercise-options-builder/TrueFalseSentenceSection";

type ExerciseOptionsBuilderProps = {
  type: ExerciseType;
  rowNumber: number;
  payloadText: string;
  accessToken: string;
  onPayloadChange: (payloadText: string) => void;
  onStatus: (message: string) => void;
};

export function ExerciseOptionsBuilder({
  type,
  rowNumber,
  payloadText,
  accessToken,
  onPayloadChange,
  onStatus,
}: ExerciseOptionsBuilderProps) {
  const hydratedTypeRef = useRef<ExerciseType | null>(null);

  const [questionsWithOptions, setQuestionsWithOptions] = useState<
    QuestionWithOptionsDraft[]
  >([createDefaultQuestionWithOptions(0)]);
  const [optionBank, setOptionBank] = useState<CanonicalOptionDraft[]>([
    createDefaultCanonicalOption(0),
    createDefaultCanonicalOption(1),
  ]);
  const [questionsWithAnswers, setQuestionsWithAnswers] = useState<
    QuestionWithAnswerDraft[]
  >([createDefaultQuestionWithAnswer(0)]);
  const [pictures, setPictures] = useState<PictureDraft[]>([
    createDefaultPicture(0),
    createDefaultPicture(1),
  ]);
  const [pictureChoiceQuestions, setPictureChoiceQuestions] = useState<
    PictureChoiceQuestionDraft[]
  >([createDefaultPictureChoiceQuestion(0)]);
  const [trueFalsePictureQuestions, setTrueFalsePictureQuestions] = useState<
    TrueFalsePictureQuestionDraft[]
  >([createDefaultTrueFalsePictureQuestion(0)]);
  const [trueFalseSentenceQuestions, setTrueFalseSentenceQuestions] = useState<
    TrueFalseSentenceQuestionDraft[]
  >([createDefaultTrueFalseSentenceQuestion(0)]);
  const [rearrangeQuestions, setRearrangeQuestions] = useState<
    RearrangeQuestionDraft[]
  >([createDefaultRearrangeQuestion(0)]);

  const supportsQuestionOptions = QUESTION_OPTIONS_TYPES.has(type);
  const supportsBankOptions = BANK_OPTIONS_TYPES.has(type);
  const supportsPictureChoice = PICTURE_CHOICE_TYPES.has(type);
  const supportsTrueFalsePicture = TRUE_FALSE_PICTURE_TYPES.has(type);
  const supportsTrueFalseSentence = TRUE_FALSE_SENTENCE_TYPES.has(type);
  const supportsRearrange = REARRANGE_TYPES.has(type);
  const supportsBuilder =
    supportsQuestionOptions ||
    supportsBankOptions ||
    supportsPictureChoice ||
    supportsTrueFalsePicture ||
    supportsTrueFalseSentence ||
    supportsRearrange;

  const includePassageFields = type === "choose-right-answers";

  const builderTitle = useMemo(() => {
    if (supportsQuestionOptions) return "Guided Options Builder";
    if (supportsPictureChoice) return "Guided Picture Builder";
    if (supportsTrueFalsePicture || supportsTrueFalseSentence) {
      return "Guided True/False Builder";
    }
    if (supportsRearrange) return "Guided Rearrange Builder";
    if (supportsBankOptions) return "Guided Options Builder";
    return "Guided Payload Builder";
  }, [
    supportsBankOptions,
    supportsPictureChoice,
    supportsQuestionOptions,
    supportsRearrange,
    supportsTrueFalsePicture,
    supportsTrueFalseSentence,
  ]);

  const hydrateFromPayload = (showStatus: boolean) => {
    if (!supportsBuilder) {
      return;
    }

    try {
      const payload = parseJsonObject(payloadText || "{}");

      if (supportsQuestionOptions) {
        setQuestionsWithOptions(
          readQuestionsWithOptions(payload, includePassageFields),
        );
      }

      if (supportsBankOptions) {
        setOptionBank(readOptionBank(payload));
        setQuestionsWithAnswers(readQuestionsWithAnswers(payload));
      }

      if (supportsPictureChoice) {
        setPictures(readPictures(payload));
        setPictureChoiceQuestions(readPictureChoiceQuestions(payload));
      }

      if (supportsTrueFalsePicture) {
        setTrueFalsePictureQuestions(readTrueFalsePictureQuestions(payload));
      }

      if (supportsTrueFalseSentence) {
        setTrueFalseSentenceQuestions(readTrueFalseSentenceQuestions(payload));
      }

      if (supportsRearrange) {
        setRearrangeQuestions(readRearrangeQuestions(payload));
      }

      if (showStatus) {
        onStatus(`Exercise #${rowNumber}: guided form loaded from payload.`);
      }
    } catch (error) {
      if (supportsQuestionOptions) {
        setQuestionsWithOptions([createDefaultQuestionWithOptions(0)]);
      }

      if (supportsBankOptions) {
        setOptionBank([
          createDefaultCanonicalOption(0),
          createDefaultCanonicalOption(1),
        ]);
        setQuestionsWithAnswers([createDefaultQuestionWithAnswer(0)]);
      }

      if (supportsPictureChoice) {
        setPictures([createDefaultPicture(0), createDefaultPicture(1)]);
        setPictureChoiceQuestions([createDefaultPictureChoiceQuestion(0)]);
      }

      if (supportsTrueFalsePicture) {
        setTrueFalsePictureQuestions([
          createDefaultTrueFalsePictureQuestion(0),
        ]);
      }

      if (supportsTrueFalseSentence) {
        setTrueFalseSentenceQuestions([
          createDefaultTrueFalseSentenceQuestion(0),
        ]);
      }

      if (supportsRearrange) {
        setRearrangeQuestions([createDefaultRearrangeQuestion(0)]);
      }

      if (showStatus) {
        onStatus(`Exercise #${rowNumber}: ${toErrorMessage(error)}`);
      }
    }
  };

  useEffect(() => {
    if (!supportsBuilder) {
      hydratedTypeRef.current = null;
      return;
    }

    if (hydratedTypeRef.current === type) {
      return;
    }

    hydrateFromPayload(false);
    hydratedTypeRef.current = type;
  }, [supportsBuilder, type]);

  if (!supportsBuilder) {
    return null;
  }

  const applyToPayload = () => {
    try {
      const payload = parseJsonObject(payloadText || "{}");

      if (supportsQuestionOptions) {
        payload.questions = questionsWithOptions.map(
          (question, questionIndex) => {
            const normalizedOptions = question.options.map(
              (option, optionIndex) => ({
                zh: option.zh.trim(),
                en: option.en.trim(),
                pinyin: option.pinyin.trim(),
                order:
                  option.order.trim().toUpperCase() ||
                  toOrderLetter(optionIndex),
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
              nextQuestion.passageZh = question.passageZh.trim();
              nextQuestion.passageEn = question.passageEn.trim();
              nextQuestion.passagePinyin = question.passagePinyin.trim();
              nextQuestion.questionPinyin = question.questionPinyin.trim();
            } else {
              nextQuestion.pinyin = question.pinyin.trim();
            }

            return nextQuestion;
          },
        );
      }

      if (supportsBankOptions) {
        payload.options = optionBank.map((option, optionIndex) => ({
          zh: option.zh.trim(),
          en: option.en.trim(),
          pinyin: option.pinyin.trim(),
          order:
            option.order.trim().toUpperCase() || toOrderLetter(optionIndex),
        }));

        payload.questions = questionsWithAnswers.map(
          (question, questionIndex) => ({
            zh: question.zh.trim(),
            en: question.en.trim(),
            pinyin: question.pinyin.trim(),
            order: toNumberValue(question.order, questionIndex + 1),
            answer: question.answer.trim().toUpperCase(),
          }),
        );
      }

      if (supportsPictureChoice) {
        payload.pictures = pictures.map((picture, pictureIndex) => ({
          url: picture.url.trim(),
          order:
            picture.order.trim().toUpperCase() || toOrderLetter(pictureIndex),
        }));

        payload.questions = pictureChoiceQuestions.map(
          (question, questionIndex) => ({
            zh: question.zh.trim(),
            en: question.en.trim(),
            pinyin: question.pinyin.trim(),
            order: toNumberValue(question.order, questionIndex + 1),
            answer: question.answer.trim().toUpperCase(),
          }),
        );
      }

      if (supportsTrueFalsePicture) {
        payload.questions = trueFalsePictureQuestions.map(
          (question, questionIndex) => ({
            zh: question.zh.trim(),
            en: question.en.trim(),
            pinyin: question.pinyin.trim(),
            order: toNumberValue(question.order, questionIndex + 1),
            picture: question.picture.trim(),
            answer: Boolean(question.answer),
          }),
        );
      }

      if (supportsTrueFalseSentence) {
        payload.questions = trueFalseSentenceQuestions.map(
          (question, questionIndex) => ({
            zh: question.zh.trim(),
            en: question.en.trim(),
            pinyin: question.pinyin.trim(),
            order: toNumberValue(question.order, questionIndex + 1),
            answer: Boolean(question.answer),
          }),
        );
      }

      if (supportsRearrange) {
        payload.questions = rearrangeQuestions.map(
          (question, questionIndex) => ({
            order: toNumberValue(question.order, questionIndex + 1),
            words: question.words.map((word, wordIndex) => ({
              zh: word.zh.trim(),
              en: word.en.trim(),
              pinyin: word.pinyin.trim(),
              order: toNumberValue(word.order, wordIndex + 1),
            })),
          }),
        );
      }

      const validation = validateExercisePayload(type, payload);
      if (validation.errors.length > 0) {
        onStatus(
          `Exercise #${rowNumber}: ${formatPayloadValidationErrors(validation.errors)}`,
        );
        return;
      }

      onPayloadChange(stringifyPrettyJson(payload));
      onStatus(`Exercise #${rowNumber}: payload synced from guided form.`);
    } catch (error) {
      onStatus(`Exercise #${rowNumber}: ${toErrorMessage(error)}`);
    }
  };

  return (
    <div className="mt-3 space-y-3 rounded-md border border-border/60 bg-muted/10 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {builderTitle}
          </p>
          <p className="text-xs text-muted-foreground">
            Edit fields here, then sync to JSON. Validation runs before payload
            is applied.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="admin-button"
            onClick={() => hydrateFromPayload(true)}
          >
            Load from Payload
          </button>
          <button
            type="button"
            className="admin-button admin-button-primary"
            onClick={applyToPayload}
          >
            Apply to Payload
          </button>
        </div>
      </div>

      {supportsQuestionOptions ? (
        <QuestionOptionsSection
          questionsWithOptions={questionsWithOptions}
          setQuestionsWithOptions={setQuestionsWithOptions}
          includePassageFields={includePassageFields}
        />
      ) : null}

      {supportsPictureChoice ? (
        <PictureChoiceSection
          accessToken={accessToken}
          pictures={pictures}
          setPictures={setPictures}
          pictureChoiceQuestions={pictureChoiceQuestions}
          setPictureChoiceQuestions={setPictureChoiceQuestions}
        />
      ) : null}

      {supportsTrueFalsePicture ? (
        <TrueFalsePictureSection
          accessToken={accessToken}
          questions={trueFalsePictureQuestions}
          setQuestions={setTrueFalsePictureQuestions}
        />
      ) : null}

      {supportsTrueFalseSentence ? (
        <TrueFalseSentenceSection
          questions={trueFalseSentenceQuestions}
          setQuestions={setTrueFalseSentenceQuestions}
        />
      ) : null}

      {supportsRearrange ? (
        <RearrangeSection
          rearrangeQuestions={rearrangeQuestions}
          setRearrangeQuestions={setRearrangeQuestions}
        />
      ) : null}

      {supportsBankOptions ? (
        <BankOptionsSection
          optionBank={optionBank}
          setOptionBank={setOptionBank}
          questionsWithAnswers={questionsWithAnswers}
          setQuestionsWithAnswers={setQuestionsWithAnswers}
        />
      ) : null}
    </div>
  );
}
