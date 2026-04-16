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
  PICTURE_TO_SENTENCE_TYPES,
  QUESTION_OPTIONS_TYPES,
  REARRANGE_TYPES,
  TRUE_FALSE_PICTURE_TYPES,
  TRUE_FALSE_SENTENCE_TYPES,
} from "./exercise-options-builder/constants";
import {
  createDefaultBankOptionsExample,
  createDefaultCanonicalOption,
  createDefaultChooseRightAnswersPassage,
  createDefaultChooseRightAnswersPassageExample,
  createDefaultPicture,
  createDefaultPictureChoiceExample,
  createDefaultPictureChoiceQuestion,
  createDefaultPictureToSentenceExample,
  createDefaultPictureToSentenceQuestion,
  createDefaultQuestionWithAnswer,
  createDefaultQuestionWithOptionsExample,
  createDefaultQuestionWithOptions,
  createDefaultRearrangeExample,
  createDefaultRearrangeQuestion,
  createDefaultTrueFalsePictureExample,
  createDefaultTrueFalsePictureQuestion,
  createDefaultTrueFalseSentenceExample,
  createDefaultTrueFalseSentenceQuestion,
  readOptionBank,
  readBankOptionsExample,
  readChooseRightAnswersPassageExample,
  readChooseRightAnswersPassages,
  readPictureChoiceExample,
  readPictureChoiceQuestions,
  readPictureToSentenceExamples,
  readPictureToSentenceQuestions,
  readPictures,
  readQuestionOptionsExample,
  readQuestionsWithAnswers,
  readQuestionsWithOptions,
  readRearrangeExamples,
  readRearrangeQuestions,
  readTrueFalsePictureExample,
  readTrueFalsePictureQuestions,
  readTrueFalseSentenceExample,
  readTrueFalseSentenceQuestions,
  toRecord,
  toNumberValue,
} from "./exercise-options-builder/helpers";
import { buildExercisePayloadFromDraft } from "./exercise-options-builder/payloadBuilder";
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
} from "./exercise-options-builder/types";
import { BankOptionsSection } from "./exercise-options-builder/BankOptionsSection";
import { ChooseRightAnswersPassageSection } from "./exercise-options-builder/ChooseRightAnswersPassageSection";
import { PictureChoiceSection } from "./exercise-options-builder/PictureChoiceSection";
import { PictureToSentenceSection } from "./exercise-options-builder/PictureToSentenceSection";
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

const ANSWER_ORDER_VALUES = new Set(["A", "B", "C", "D", "E", "F"]);

function getPayloadExampleRecords(payload: Record<string, unknown>) {
  const examplesValue = Array.isArray(payload.examples) ? payload.examples : [];
  const normalizedExamples = examplesValue
    .map((entry) => toRecord(entry))
    .filter((entry) => Object.keys(entry).length > 0);

  if (normalizedExamples.length > 0) {
    return normalizedExamples;
  }

  const directExample = toRecord(payload.example);
  if (Object.keys(directExample).length > 0) {
    return [directExample];
  }

  return [] as Record<string, unknown>[];
}

export function ExerciseOptionsBuilder({
  type,
  rowNumber,
  payloadText,
  accessToken,
  onPayloadChange,
  onStatus,
}: ExerciseOptionsBuilderProps) {
  const hydratedTypeRef = useRef<ExerciseType | null>(null);
  const lastAutoSyncedPayloadRef = useRef("");
  const [builderHydrated, setBuilderHydrated] = useState(false);

  const [questionsWithOptions, setQuestionsWithOptions] = useState<
    QuestionWithOptionsDraft[]
  >([createDefaultQuestionWithOptions(0)]);
  const [questionOptionsExamples, setQuestionOptionsExamples] = useState<
    QuestionWithOptionsExampleDraft[]
  >([createDefaultQuestionWithOptionsExample()]);
  const [chooseRightAnswerPassages, setChooseRightAnswerPassages] = useState<
    ChooseRightAnswersPassageDraft[]
  >([createDefaultChooseRightAnswersPassage(0)]);
  const [
    chooseRightAnswerPassageExamples,
    setChooseRightAnswerPassageExamples,
  ] = useState<ChooseRightAnswersPassageExampleDraft[]>([
    createDefaultChooseRightAnswersPassageExample(),
  ]);
  const [optionBank, setOptionBank] = useState<CanonicalOptionDraft[]>([
    createDefaultCanonicalOption(0),
    createDefaultCanonicalOption(1),
  ]);
  const [questionsWithAnswers, setQuestionsWithAnswers] = useState<
    QuestionWithAnswerDraft[]
  >([createDefaultQuestionWithAnswer(0)]);
  const [bankOptionsExamples, setBankOptionsExamples] = useState<
    BankOptionsExampleDraft[]
  >([createDefaultBankOptionsExample()]);
  const [pictures, setPictures] = useState<PictureDraft[]>([
    createDefaultPicture(0),
    createDefaultPicture(1),
  ]);
  const [pictureChoiceQuestions, setPictureChoiceQuestions] = useState<
    PictureChoiceQuestionDraft[]
  >([createDefaultPictureChoiceQuestion(0)]);
  const [pictureChoiceExamples, setPictureChoiceExamples] = useState<
    PictureChoiceExampleDraft[]
  >([createDefaultPictureChoiceExample()]);
  const [pictureToSentenceQuestions, setPictureToSentenceQuestions] = useState<
    PictureToSentenceQuestionDraft[]
  >([createDefaultPictureToSentenceQuestion(0)]);
  const [pictureToSentenceExamples, setPictureToSentenceExamples] = useState<
    PictureToSentenceExampleDraft[]
  >([createDefaultPictureToSentenceExample()]);
  const [trueFalsePictureQuestions, setTrueFalsePictureQuestions] = useState<
    TrueFalsePictureQuestionDraft[]
  >([createDefaultTrueFalsePictureQuestion(0)]);
  const [trueFalsePictureExamples, setTrueFalsePictureExamples] = useState<
    TrueFalsePictureExampleDraft[]
  >([createDefaultTrueFalsePictureExample()]);
  const [trueFalseSentenceQuestions, setTrueFalseSentenceQuestions] = useState<
    TrueFalseSentenceQuestionDraft[]
  >([createDefaultTrueFalseSentenceQuestion(0)]);
  const [trueFalseSentenceExamples, setTrueFalseSentenceExamples] = useState<
    TrueFalseSentenceExampleDraft[]
  >([createDefaultTrueFalseSentenceExample()]);
  const [rearrangeQuestions, setRearrangeQuestions] = useState<
    RearrangeQuestionDraft[]
  >([createDefaultRearrangeQuestion(0, type)]);
  const [rearrangeExamples, setRearrangeExamples] = useState<
    RearrangeExampleDraft[]
  >([createDefaultRearrangeExample(type)]);

  const supportsChooseRightAnswersPassages = type === "choose-right-answers";
  const supportsQuestionOptions =
    QUESTION_OPTIONS_TYPES.has(type) && !supportsChooseRightAnswersPassages;
  const supportsBankOptions = BANK_OPTIONS_TYPES.has(type);
  const supportsPictureChoice = PICTURE_CHOICE_TYPES.has(type);
  const supportsPictureToSentence = PICTURE_TO_SENTENCE_TYPES.has(type);
  const supportsTrueFalsePicture = TRUE_FALSE_PICTURE_TYPES.has(type);
  const supportsTrueFalseSentence = TRUE_FALSE_SENTENCE_TYPES.has(type);
  const supportsRearrange = REARRANGE_TYPES.has(type);
  const supportsBuilder =
    supportsChooseRightAnswersPassages ||
    supportsQuestionOptions ||
    supportsBankOptions ||
    supportsPictureChoice ||
    supportsPictureToSentence ||
    supportsTrueFalsePicture ||
    supportsTrueFalseSentence ||
    supportsRearrange;

  const includePassageFields = type === "listen-choose-options";
  const useQuestionPinyinField = false;

  const builderTitle = useMemo(() => {
    if (supportsChooseRightAnswersPassages) return "Guided Passage Builder";
    if (supportsQuestionOptions) return "Guided Options Builder";
    if (supportsPictureChoice) return "Guided Picture Builder";
    if (supportsPictureToSentence) return "Guided Picture-to-Sentence Builder";
    if (supportsTrueFalsePicture || supportsTrueFalseSentence) {
      return "Guided True/False Builder";
    }
    if (supportsRearrange) return "Guided Rearrange Builder";
    if (supportsBankOptions) return "Guided Options Builder";
    return "Guided Payload Builder";
  }, [
    supportsBankOptions,
    supportsChooseRightAnswersPassages,
    supportsPictureChoice,
    supportsPictureToSentence,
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
      const payloadExampleRecords = getPayloadExampleRecords(payload);

      if (supportsChooseRightAnswersPassages) {
        setChooseRightAnswerPassages(readChooseRightAnswersPassages(payload));
        setChooseRightAnswerPassageExamples(
          payloadExampleRecords.length > 0
            ? payloadExampleRecords.map((record, index) => ({
                ...readChooseRightAnswersPassageExample({ example: record }),
                order: toNumberValue(record.order, index),
              }))
            : [readChooseRightAnswersPassageExample(payload)],
        );
      }

      if (supportsQuestionOptions) {
        setQuestionsWithOptions(
          readQuestionsWithOptions(
            payload,
            includePassageFields,
            useQuestionPinyinField,
          ),
        );
        setQuestionOptionsExamples(
          payloadExampleRecords.length > 0
            ? payloadExampleRecords.map((record, index) => ({
                ...readQuestionOptionsExample(
                  { example: record },
                  includePassageFields,
                  useQuestionPinyinField,
                ),
                order: toNumberValue(record.order, index),
              }))
            : [
                readQuestionOptionsExample(
                  payload,
                  includePassageFields,
                  useQuestionPinyinField,
                ),
              ],
        );
      }

      if (supportsBankOptions) {
        const optionBankDraft = readOptionBank(payload);
        const defaultOrder =
          optionBankDraft
            .map((option) => option.order.trim().toUpperCase())
            .find((order) => ANSWER_ORDER_VALUES.has(order)) ?? "A";

        const answerByOptionText = new Map<string, string>();
        optionBankDraft.forEach((option) => {
          const order = option.order.trim().toUpperCase();
          if (!ANSWER_ORDER_VALUES.has(order)) {
            return;
          }

          const zh = option.zh.trim();
          const en = option.en.trim();
          if (zh) {
            answerByOptionText.set(zh, order);
          }
          if (en) {
            answerByOptionText.set(en, order);
          }
        });

        const normalizedQuestionsWithAnswers = readQuestionsWithAnswers(
          payload,
          optionBankDraft,
        ).map((question) => {
          const rawAnswer = question.answer.trim();
          const parsedOrder = rawAnswer
            .match(/\b([A-F])\b/i)?.[1]
            ?.toUpperCase();
          const resolvedOrder =
            (parsedOrder && ANSWER_ORDER_VALUES.has(parsedOrder)
              ? parsedOrder
              : undefined) ??
            answerByOptionText.get(rawAnswer) ??
            defaultOrder;

          return {
            ...question,
            answer: resolvedOrder,
          };
        });

        const rawBankExamples =
          payloadExampleRecords.length > 0
            ? payloadExampleRecords.map((record) =>
                readBankOptionsExample({ example: record }),
              )
            : [readBankOptionsExample(payload)];

        const normalizedBankExamples = rawBankExamples.map(
          (rawBankOptionsExample, index) => {
            const rawExampleAnswer = rawBankOptionsExample.answer.trim();
            const parsedExampleOrder = rawExampleAnswer
              .match(/\b([A-F])\b/i)?.[1]
              ?.toUpperCase();
            const normalizedExampleAnswer =
              (parsedExampleOrder && ANSWER_ORDER_VALUES.has(parsedExampleOrder)
                ? parsedExampleOrder
                : undefined) ??
              answerByOptionText.get(rawExampleAnswer) ??
              defaultOrder;

            return {
              ...rawBankOptionsExample,
              order: toNumberValue(rawBankOptionsExample.order, index),
              answer: normalizedExampleAnswer,
            };
          },
        );

        setOptionBank(optionBankDraft);
        setQuestionsWithAnswers(normalizedQuestionsWithAnswers);
        setBankOptionsExamples(normalizedBankExamples);
      }

      if (supportsPictureChoice) {
        setPictures(readPictures(payload));
        setPictureChoiceQuestions(readPictureChoiceQuestions(payload));
        setPictureChoiceExamples(
          payloadExampleRecords.length > 0
            ? payloadExampleRecords.map((record, index) => ({
                ...readPictureChoiceExample({ example: record }),
                order: toNumberValue(record.order, index),
              }))
            : [readPictureChoiceExample(payload)],
        );
      }

      if (supportsPictureToSentence) {
        setPictures(readPictures(payload));
        setPictureToSentenceQuestions(readPictureToSentenceQuestions(payload));
        setPictureToSentenceExamples(readPictureToSentenceExamples(payload));
      }

      if (supportsTrueFalsePicture) {
        setTrueFalsePictureQuestions(readTrueFalsePictureQuestions(payload));
        setTrueFalsePictureExamples(
          payloadExampleRecords.length > 0
            ? payloadExampleRecords.map((record, index) => ({
                ...readTrueFalsePictureExample({ example: record }),
                order: toNumberValue(record.order, index),
              }))
            : [readTrueFalsePictureExample(payload)],
        );
      }

      if (supportsTrueFalseSentence) {
        setTrueFalseSentenceQuestions(readTrueFalseSentenceQuestions(payload));
        setTrueFalseSentenceExamples(
          payloadExampleRecords.length > 0
            ? payloadExampleRecords.map((record, index) => ({
                ...readTrueFalseSentenceExample({ example: record }),
                order: toNumberValue(record.order, index),
              }))
            : [readTrueFalseSentenceExample(payload)],
        );
      }

      if (supportsRearrange) {
        setRearrangeQuestions(readRearrangeQuestions(payload, type));
        setRearrangeExamples(readRearrangeExamples(payload, type));
      }

      if (showStatus) {
        onStatus(`Exercise #${rowNumber}: guided form loaded from payload.`);
      }
    } catch (error) {
      if (supportsChooseRightAnswersPassages) {
        setChooseRightAnswerPassages([
          createDefaultChooseRightAnswersPassage(0),
        ]);
        setChooseRightAnswerPassageExamples([
          createDefaultChooseRightAnswersPassageExample(),
        ]);
      }

      if (supportsQuestionOptions) {
        setQuestionsWithOptions([createDefaultQuestionWithOptions(0)]);
        setQuestionOptionsExamples([createDefaultQuestionWithOptionsExample()]);
      }

      if (supportsBankOptions) {
        setOptionBank([
          createDefaultCanonicalOption(0),
          createDefaultCanonicalOption(1),
        ]);
        setQuestionsWithAnswers([createDefaultQuestionWithAnswer(0)]);
        setBankOptionsExamples([createDefaultBankOptionsExample()]);
      }

      if (supportsPictureChoice) {
        setPictures([createDefaultPicture(0), createDefaultPicture(1)]);
        setPictureChoiceQuestions([createDefaultPictureChoiceQuestion(0)]);
        setPictureChoiceExamples([createDefaultPictureChoiceExample()]);
      }

      if (supportsPictureToSentence) {
        setPictures([createDefaultPicture(0), createDefaultPicture(1)]);
        setPictureToSentenceQuestions([
          createDefaultPictureToSentenceQuestion(0),
        ]);
        setPictureToSentenceExamples([createDefaultPictureToSentenceExample()]);
      }

      if (supportsTrueFalsePicture) {
        setTrueFalsePictureQuestions([
          createDefaultTrueFalsePictureQuestion(0),
        ]);
        setTrueFalsePictureExamples([createDefaultTrueFalsePictureExample()]);
      }

      if (supportsTrueFalseSentence) {
        setTrueFalseSentenceQuestions([
          createDefaultTrueFalseSentenceQuestion(0),
        ]);
        setTrueFalseSentenceExamples([createDefaultTrueFalseSentenceExample()]);
      }

      if (supportsRearrange) {
        setRearrangeQuestions([createDefaultRearrangeQuestion(0, type)]);
        setRearrangeExamples([createDefaultRearrangeExample(type)]);
      }

      if (showStatus) {
        onStatus(`Exercise #${rowNumber}: ${toErrorMessage(error)}`);
      }
    }
  };

  const buildPayloadFromDraft = (basePayload: Record<string, unknown>) =>
    buildExercisePayloadFromDraft({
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
    });

  useEffect(() => {
    if (!supportsBuilder || !builderHydrated) {
      return;
    }

    try {
      const basePayload = parseJsonObject(payloadText || "{}");
      const nextPayload = buildPayloadFromDraft(basePayload);
      const nextPayloadText = stringifyPrettyJson(nextPayload);

      if (
        nextPayloadText === payloadText ||
        nextPayloadText === lastAutoSyncedPayloadRef.current
      ) {
        return;
      }

      lastAutoSyncedPayloadRef.current = nextPayloadText;
      onPayloadChange(nextPayloadText);
    } catch {
      // Keep guided inputs interactive even if payload JSON is temporarily invalid.
    }
  }, [
    bankOptionsExamples,
    builderHydrated,
    chooseRightAnswerPassageExamples,
    chooseRightAnswerPassages,
    includePassageFields,
    useQuestionPinyinField,
    onPayloadChange,
    optionBank,
    payloadText,
    pictureChoiceExamples,
    pictureChoiceQuestions,
    pictureToSentenceExamples,
    pictureToSentenceQuestions,
    pictures,
    questionOptionsExamples,
    questionsWithAnswers,
    questionsWithOptions,
    rearrangeExamples,
    rearrangeQuestions,
    supportsBankOptions,
    supportsBuilder,
    supportsChooseRightAnswersPassages,
    supportsPictureChoice,
    supportsPictureToSentence,
    supportsQuestionOptions,
    supportsRearrange,
    supportsTrueFalsePicture,
    supportsTrueFalseSentence,
    trueFalsePictureExamples,
    trueFalsePictureQuestions,
    trueFalseSentenceExamples,
    trueFalseSentenceQuestions,
    type,
  ]);

  useEffect(() => {
    if (!supportsBuilder || !builderHydrated) {
      return;
    }

    // External payload updates (lesson/single auto-fill) must hydrate local
    // draft state first, otherwise the builder can overwrite fresh data.
    if (payloadText === lastAutoSyncedPayloadRef.current) {
      return;
    }

    hydrateFromPayload(false);
  }, [builderHydrated, payloadText, supportsBuilder]);

  useEffect(() => {
    if (!supportsBuilder) {
      hydratedTypeRef.current = null;
      setBuilderHydrated(false);
      return;
    }

    if (hydratedTypeRef.current === type) {
      return;
    }

    setBuilderHydrated(false);
    hydrateFromPayload(false);
    hydratedTypeRef.current = type;
    setBuilderHydrated(true);
  }, [supportsBuilder, type]);

  if (!supportsBuilder) {
    return null;
  }

  const applyToPayload = () => {
    try {
      const payload = buildPayloadFromDraft(
        parseJsonObject(payloadText || "{}"),
      );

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
          questionOptionsExamples={questionOptionsExamples}
          setQuestionOptionsExamples={setQuestionOptionsExamples}
          includePassageFields={includePassageFields}
          useQuestionPinyinField={useQuestionPinyinField}
        />
      ) : null}

      {supportsChooseRightAnswersPassages ? (
        <ChooseRightAnswersPassageSection
          passages={chooseRightAnswerPassages}
          setPassages={setChooseRightAnswerPassages}
          examples={chooseRightAnswerPassageExamples}
          setExamples={setChooseRightAnswerPassageExamples}
        />
      ) : null}

      {supportsPictureChoice ? (
        <PictureChoiceSection
          accessToken={accessToken}
          pictures={pictures}
          setPictures={setPictures}
          pictureChoiceQuestions={pictureChoiceQuestions}
          setPictureChoiceQuestions={setPictureChoiceQuestions}
          pictureChoiceExamples={pictureChoiceExamples}
          setPictureChoiceExamples={setPictureChoiceExamples}
        />
      ) : null}

      {supportsTrueFalsePicture ? (
        <TrueFalsePictureSection
          accessToken={accessToken}
          examples={trueFalsePictureExamples}
          setExamples={setTrueFalsePictureExamples}
          questions={trueFalsePictureQuestions}
          setQuestions={setTrueFalsePictureQuestions}
        />
      ) : null}

      {supportsPictureToSentence ? (
        <PictureToSentenceSection
          accessToken={accessToken}
          pictures={pictures}
          setPictures={setPictures}
          questions={pictureToSentenceQuestions}
          setQuestions={setPictureToSentenceQuestions}
          examples={pictureToSentenceExamples}
          setExamples={setPictureToSentenceExamples}
        />
      ) : null}

      {supportsTrueFalseSentence ? (
        <TrueFalseSentenceSection
          showSentenceFields={
            type === "listen-decide-true-false-sentence" ||
            type === "read-decide-true-false-sentence"
          }
          examples={trueFalseSentenceExamples}
          setExamples={setTrueFalseSentenceExamples}
          questions={trueFalseSentenceQuestions}
          setQuestions={setTrueFalseSentenceQuestions}
        />
      ) : null}

      {supportsRearrange ? (
        <RearrangeSection
          type={type}
          rearrangeQuestions={rearrangeQuestions}
          setRearrangeQuestions={setRearrangeQuestions}
          rearrangeExamples={rearrangeExamples}
          setRearrangeExamples={setRearrangeExamples}
        />
      ) : null}

      {supportsBankOptions ? (
        <BankOptionsSection
          optionBank={optionBank}
          setOptionBank={setOptionBank}
          questionsWithAnswers={questionsWithAnswers}
          setQuestionsWithAnswers={setQuestionsWithAnswers}
          bankOptionsExamples={bankOptionsExamples}
          setBankOptionsExamples={setBankOptionsExamples}
        />
      ) : null}
    </div>
  );
}
