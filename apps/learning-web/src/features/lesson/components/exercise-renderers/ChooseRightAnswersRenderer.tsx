import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  ChooseRightAnswersPractice,
  type ChooseRightAnswersOption,
  type ChooseRightAnswersQuestion,
} from "../exercise-practice/ChooseRightAnswersPractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import {
  fallbackChoiceId,
  resolveExerciseTitle,
  toChoiceId,
  toPositiveOrder,
  toRecord,
  toText,
  type GenericRecord,
} from "./shared";

function normalizeChoiceId(value: unknown): string | undefined {
  return toChoiceId(value);
}

function choiceSortValue(value: string): [number, string] {
  const candidate = value.trim().toUpperCase();
  if (candidate.length === 1) {
    const code = candidate.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      return [0, candidate];
    }
  }

  const parsed = Number(candidate);
  if (Number.isFinite(parsed)) {
    return [1, parsed.toString().padStart(8, "0")];
  }

  return [2, candidate];
}

function sortByChoiceId(
  left: ChooseRightAnswersOption,
  right: ChooseRightAnswersOption,
) {
  const [leftGroup, leftValue] = choiceSortValue(left.id);
  const [rightGroup, rightValue] = choiceSortValue(right.id);
  if (leftGroup !== rightGroup) {
    return leftGroup - rightGroup;
  }

  return leftValue.localeCompare(rightValue);
}

function resolveOptionsFromUnknown(value: unknown): ChooseRightAnswersOption[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const optionById = new Map<string, ChooseRightAnswersOption>();

  value.forEach((optionEntry, index) => {
    if (typeof optionEntry === "string") {
      const text = toText(optionEntry);
      if (!text) {
        return;
      }

      const id = fallbackChoiceId(index);
      optionById.set(id, {
        id,
        textZh: text,
      });
      return;
    }

    const option = toRecord(optionEntry);
    if (!option) {
      return;
    }

    const id =
      normalizeChoiceId(option.order ?? option.id) ?? fallbackChoiceId(index);
    if (!id || optionById.has(id)) {
      return;
    }

    optionById.set(id, {
      id,
      textZh: toText(option.zh ?? option.text ?? option.en),
      textPinyin: toText(option.textPinyin ?? option.pinyin),
      textEnglish: toText(
        option.en ??
          option.textEn ??
          option.textEnglish ??
          option.english ??
          option.text,
      ),
    });
  });

  return Array.from(optionById.values()).sort(sortByChoiceId);
}

function resolveAnswerOptionId(
  rawAnswer: string | undefined,
  options: ChooseRightAnswersOption[],
): string | undefined {
  if (!rawAnswer) {
    return undefined;
  }

  const upper = rawAnswer.toUpperCase();
  if (options.some((option) => option.id === upper)) {
    return upper;
  }

  const normalized = rawAnswer.toLowerCase();
  const matchedByLabel = options.find((option) => {
    const labels = [option.textZh, option.textEnglish, option.textPinyin]
      .filter((label): label is string => Boolean(label))
      .map((label) => label.toLowerCase());

    return labels.includes(normalized);
  });

  return matchedByLabel?.id;
}

function mapQuestionFromRecord(args: {
  exerciseId: string;
  record: GenericRecord;
  index: number;
}): ChooseRightAnswersQuestion {
  const { exerciseId, record, index } = args;
  const options = resolveOptionsFromUnknown(record.options);
  const rawAnswer = toText(
    record.answer ?? record.correctOptionId ?? record.correctAnswer,
  );

  return {
    id: `${exerciseId}-choose-right-q-${index + 1}`,
    order: toPositiveOrder(record.order, index + 1),
    passageZh: toText(record.passageZh ?? record.passage ?? record.contextZh),
    passagePinyin: toText(
      record.passagePinyin ?? record.passageZhPinyin ?? record.contextPinyin,
    ),
    passageEnglish: toText(
      record.passageEn ?? record.passageEnglish ?? record.contextEn,
    ),
    promptZh: toText(
      record.zh ?? record.question ?? record.questionZh ?? record.textZh,
    ),
    promptPinyin: toText(
      record.questionPinyin ?? record.textPinyin ?? record.pinyin,
    ),
    promptEnglish: toText(
      record.en ??
        record.questionEn ??
        record.textEn ??
        record.textEnglish ??
        record.meaning ??
        record.translation,
    ),
    options,
    correctOptionId: resolveAnswerOptionId(rawAnswer, options),
  };
}

function resolveQuestions(exercise: IExercise): ChooseRightAnswersQuestion[] {
  const payload = exercise as unknown as GenericRecord;

  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    const mapped = payload.questions
      .map((entry, index) => {
        const record = toRecord(entry);
        if (!record) {
          return null;
        }

        return mapQuestionFromRecord({
          exerciseId: exercise._id,
          record,
          index,
        });
      })
      .filter(
        (question): question is ChooseRightAnswersQuestion => question !== null,
      )
      .sort((left, right) => left.order - right.order);

    if (mapped.length > 0) {
      return mapped;
    }
  }

  const fallbackOptions = resolveOptionsFromUnknown(payload.options);
  const fallbackQuestion: ChooseRightAnswersQuestion = {
    id: `${exercise._id}-choose-right-q-1`,
    order: 1,
    passageZh: toText(payload.passageZh),
    passagePinyin: toText(payload.passagePinyin),
    passageEnglish: toText(payload.passageEn),
    promptZh: toText(payload.question),
    promptPinyin: toText(payload.questionPinyin),
    promptEnglish: toText(payload.questionEn),
    options: fallbackOptions,
    correctOptionId: resolveAnswerOptionId(
      toText(payload.correctOptionId),
      fallbackOptions,
    ),
  };

  const hasAnyContent =
    Boolean(
      fallbackQuestion.passageZh ||
      fallbackQuestion.passageEnglish ||
      fallbackQuestion.promptZh ||
      fallbackQuestion.promptEnglish,
    ) || fallbackOptions.length > 0;

  return hasAnyContent ? [fallbackQuestion] : [];
}

function resolveExample(exercise: IExercise): {
  exampleQuestion?: ChooseRightAnswersQuestion;
  exampleAnswerOptionId?: string;
} {
  const payload = exercise as unknown as GenericRecord;
  const example = toRecord(payload.example);
  if (!example) {
    return {};
  }

  const mappedExample = mapQuestionFromRecord({
    exerciseId: exercise._id,
    record: {
      ...example,
      order: 0,
    },
    index: 0,
  });

  return {
    exampleQuestion: {
      ...mappedExample,
      id: `${exercise._id}-choose-right-example`,
      order: 0,
    },
    exampleAnswerOptionId: mappedExample.correctOptionId,
  };
}

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Choose Right Answers");
}

export function ChooseRightAnswersRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const questions = useMemo(() => resolveQuestions(exercise), [exercise]);
  const exampleData = useMemo(() => resolveExample(exercise), [exercise]);

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "choose-right-answers",
    {
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  return (
    <ChooseRightAnswersPractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Read each passage and choose the right answer option (A-C)."
      questionNumberStart={questionNumberStart}
      questions={questions}
      exampleQuestion={exampleData.exampleQuestion}
      exampleAnswerOptionId={exampleData.exampleAnswerOptionId}
      visibility={{
        showPinyin: visibility.showPinyin,
        showEnglish: visibility.showEnglish,
        showAnswers: visibility.showAnswers,
      }}
      onVisibilityChange={setVisibility}
      onSubmitResult={(result) => {
        onAnswered(exercise._id, result.isCorrect);
      }}
    />
  );
}
