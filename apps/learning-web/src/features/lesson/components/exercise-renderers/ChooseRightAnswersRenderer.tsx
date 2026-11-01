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
  toArray,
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

type PassageFields = {
  passageZh?: string;
  passagePinyin?: string;
  passageEnglish?: string;
};

function resolvePassageFields(record: GenericRecord): PassageFields {
  return {
    passageZh: toText(record.passageZh ?? record.passage ?? record.contextZh),
    passagePinyin: toText(
      record.passagePinyin ?? record.passageZhPinyin ?? record.contextPinyin,
    ),
    passageEnglish: toText(
      record.passageEn ?? record.passageEnglish ?? record.contextEn,
    ),
  };
}

function resolvePassageGroupId(
  exerciseId: string,
  passage: PassageFields,
): string | undefined {
  const key = [
    passage.passageZh,
    passage.passagePinyin,
    passage.passageEnglish,
  ]
    .map((value) => value?.trim() ?? "")
    .join("\u0000");

  return key.replace(/\u0000/g, "").trim()
    ? `${exerciseId}-choose-right-flat-passage-${key}`
    : undefined;
}

function mapQuestionFromRecord(args: {
  record: GenericRecord;
  id: string;
  order: number;
  inheritedPassage?: PassageFields;
  passageGroupId?: string;
}): ChooseRightAnswersQuestion {
  const { id, order, record, inheritedPassage, passageGroupId } = args;
  const options = resolveOptionsFromUnknown(record.options);
  const rawAnswer = toText(
    record.answer ?? record.correctOptionId ?? record.correctAnswer,
  );

  const directPassage = resolvePassageFields(record);

  return {
    id,
    order,
    passageGroupId,
    passageZh: directPassage.passageZh ?? inheritedPassage?.passageZh,
    passagePinyin:
      directPassage.passagePinyin ?? inheritedPassage?.passagePinyin,
    passageEnglish:
      directPassage.passageEnglish ?? inheritedPassage?.passageEnglish,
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

  const topLevelEntries = toArray(payload.questions)
    .map((entry, index) => {
      const record = toRecord(entry);
      if (!record) {
        return null;
      }

      return {
        index,
        record,
        order: toPositiveOrder(record.order, index + 1),
      };
    })
    .filter(
      (
        entry,
      ): entry is {
        index: number;
        record: GenericRecord;
        order: number;
      } => entry !== null,
    )
    .sort((left, right) => left.order - right.order);

  if (topLevelEntries.length > 0) {
    let runningOrder = 1;
    const mapped: ChooseRightAnswersQuestion[] = [];

    topLevelEntries.forEach((entry, sortedPassageIndex) => {
      const nestedRecords = toArray(entry.record.questions)
        .map((questionEntry) => toRecord(questionEntry))
        .filter((record): record is GenericRecord => record !== null)
        .map((record, nestedIndex) => ({
          record,
          order: toPositiveOrder(record.order, nestedIndex + 1),
        }))
        .sort((left, right) => left.order - right.order);

      if (nestedRecords.length > 0) {
        const inheritedPassage = resolvePassageFields(entry.record);
        const passageGroupId =
          `${exercise._id}-choose-right-passage-` +
          `${toPositiveOrder(entry.record.order, sortedPassageIndex + 1)}-` +
          `${sortedPassageIndex + 1}`;

        nestedRecords.forEach((nested, nestedIndex) => {
          mapped.push(
            mapQuestionFromRecord({
              id:
                `${exercise._id}-choose-right-p` +
                `${sortedPassageIndex + 1}-q${nestedIndex + 1}`,
              order: runningOrder,
              record: nested.record,
              inheritedPassage,
              passageGroupId,
            }),
          );
          runningOrder += 1;
        });

        return;
      }

      const directPassage = resolvePassageFields(entry.record);
      mapped.push(
        mapQuestionFromRecord({
          id: `${exercise._id}-choose-right-q-${runningOrder}`,
          order: runningOrder,
          record: entry.record,
          passageGroupId: resolvePassageGroupId(
            exercise._id,
            directPassage,
          ),
        }),
      );
      runningOrder += 1;
    });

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
      toText(
        payload.answer ?? payload.correctOptionId ?? payload.correctAnswer,
      ),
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
  const exampleFromArray = toArray(payload.examples)
    .map((entry) => toRecord(entry))
    .find(
      (record): record is GenericRecord =>
        record !== null && Object.keys(record).length > 0,
    );

  const example = exampleFromArray ?? toRecord(payload.example);
  if (!example || Object.keys(example).length === 0) {
    return {};
  }

  const groupedExampleQuestions = toArray(example.questions)
    .map((entry) => toRecord(entry))
    .filter((record): record is GenericRecord => record !== null)
    .map((record, index) => ({
      record,
      order: toPositiveOrder(record.order, index + 1),
    }))
    .sort((left, right) => left.order - right.order);

  const firstGroupedExample = groupedExampleQuestions[0];

  if (firstGroupedExample) {
    const inheritedPassage = resolvePassageFields(example);
    const mappedGroupedExample = mapQuestionFromRecord({
      id: `${exercise._id}-choose-right-example`,
      order: 0,
      record: firstGroupedExample.record,
      inheritedPassage,
      passageGroupId: `${exercise._id}-choose-right-example-passage`,
    });

    return {
      exampleQuestion: mappedGroupedExample,
      exampleAnswerOptionId: mappedGroupedExample.correctOptionId,
    };
  }

  const mappedExample = mapQuestionFromRecord({
    id: `${exercise._id}-choose-right-example`,
    order: 0,
    record: example,
  });

  return {
    exampleQuestion: mappedExample,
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
        onAnswered(exercise._id, result.isCorrect, {
          ...result,
          answers: result.selectionsByQuestion,
        });
      }}
    />
  );
}
