import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  FillTheBlanksPractice,
  type FillTheBlanksOption,
  type FillTheBlanksQuestion,
} from "../exercise-practice/FillTheBlanksPractice";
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

function sortByChoiceId(left: FillTheBlanksOption, right: FillTheBlanksOption) {
  const [leftGroup, leftValue] = choiceSortValue(left.id);
  const [rightGroup, rightValue] = choiceSortValue(right.id);
  if (leftGroup !== rightGroup) {
    return leftGroup - rightGroup;
  }

  return leftValue.localeCompare(rightValue);
}

function resolveOptions(exercise: IExercise): FillTheBlanksOption[] {
  const payload = exercise as unknown as GenericRecord;
  const optionById = new Map<string, FillTheBlanksOption>();

  if (Array.isArray(payload.options)) {
    payload.options.forEach((optionEntry, index) => {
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
  }

  return Array.from(optionById.values()).sort(sortByChoiceId);
}

function resolveCorrectOptionId(
  rawAnswer: string | undefined,
  options: FillTheBlanksOption[],
): string | undefined {
  if (!rawAnswer) {
    return undefined;
  }

  const upper = rawAnswer.toUpperCase();
  if (options.some((option) => option.id === upper)) {
    return upper;
  }

  const normalized = rawAnswer.toLowerCase();
  for (const option of options) {
    const candidates = [option.textZh, option.textEnglish, option.textPinyin]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toLowerCase());

    if (candidates.includes(normalized)) {
      return option.id;
    }
  }

  return undefined;
}

function resolveQuestions(
  exercise: IExercise,
  options: FillTheBlanksOption[],
): FillTheBlanksQuestion[] {
  const payload = exercise as unknown as GenericRecord;

  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    const questions: FillTheBlanksQuestion[] = [];

    payload.questions.forEach((questionEntry, index) => {
      const question = toRecord(questionEntry);
      if (!question) {
        return;
      }

      const order = toPositiveOrder(question.order, index + 1);
      const rawAnswer = toText(
        question.answer ?? question.correctAnswer ?? question.correctOptionId,
      );

      questions.push({
        id: `${exercise._id}-fill-q-${order}-${index + 1}`,
        order,
        sentenceZh: toText(question.zh ?? question.sentence ?? question.textZh),
        sentencePinyin: toText(
          question.sentencePinyin ??
            question.questionPinyin ??
            question.textPinyin ??
            question.pinyin,
        ),
        sentenceEnglish: toText(
          question.en ??
            question.textEn ??
            question.textEnglish ??
            question.questionEn ??
            question.meaning ??
            question.translation ??
            question.sentenceEn,
        ),
        correctOptionId: resolveCorrectOptionId(rawAnswer, options),
      });
    });

    questions.sort((a, b) => a.order - b.order);
    if (questions.length > 0) {
      return questions;
    }
  }

  const example = toRecord(payload.example);
  const rawAnswer = toText(payload.correctAnswer ?? example?.answer);

  return [
    {
      id: `${exercise._id}-fill-q-1`,
      order: 1,
      sentenceZh: toText(payload.sentence ?? example?.zh),
      sentencePinyin: toText(
        payload.sentencePinyin ?? example?.sentencePinyin ?? example?.pinyin,
      ),
      sentenceEnglish: toText(example?.en),
      correctOptionId: resolveCorrectOptionId(rawAnswer, options),
    },
  ];
}

function resolveExample(
  exercise: IExercise,
  options: FillTheBlanksOption[],
): {
  exampleQuestion?: FillTheBlanksQuestion;
  exampleAnswerOptionId?: string;
} {
  const payload = exercise as unknown as GenericRecord;
  const example = toRecord(payload.example);
  if (!example) {
    return {};
  }

  const rawAnswer = toText(
    example.answer ??
      example.correctAnswer ??
      example.correctOptionId ??
      payload.correctAnswer,
  );
  const resolvedAnswer =
    resolveCorrectOptionId(rawAnswer, options) ?? normalizeChoiceId(rawAnswer);

  return {
    exampleQuestion: {
      id: `${exercise._id}-fill-example`,
      order: 0,
      sentenceZh: toText(example.zh ?? example.sentence ?? payload.sentence),
      sentencePinyin: toText(
        example.sentencePinyin ?? example.pinyin ?? payload.sentencePinyin,
      ),
      sentenceEnglish: toText(
        example.en ??
          example.textEn ??
          example.textEnglish ??
          example.sentenceEn,
      ),
      correctOptionId: resolvedAnswer,
    },
    exampleAnswerOptionId: resolvedAnswer,
  };
}

function withFallbackOptionsFromQuestions(
  options: FillTheBlanksOption[],
  questions: FillTheBlanksQuestion[],
): FillTheBlanksOption[] {
  if (options.length > 0) {
    return options;
  }

  const optionById = new Map<string, FillTheBlanksOption>();
  questions.forEach((question) => {
    const id = normalizeChoiceId(question.correctOptionId);
    if (!id || optionById.has(id)) {
      return;
    }

    optionById.set(id, {
      id,
      textZh: `Option ${id}`,
    });
  });

  return Array.from(optionById.values()).sort(sortByChoiceId);
}

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Fill The Blanks");
}

export function FillTheBlanksRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const options = useMemo(() => resolveOptions(exercise), [exercise]);
  const questions = useMemo(
    () => resolveQuestions(exercise, options),
    [exercise, options],
  );
  const resolvedOptions = useMemo(
    () => withFallbackOptionsFromQuestions(options, questions),
    [options, questions],
  );
  const exampleData = useMemo(
    () => resolveExample(exercise, resolvedOptions),
    [exercise, resolvedOptions],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "fill-the-blanks",
    {
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  return (
    <FillTheBlanksPractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Choose the proper option letter to complete each sentence."
      questionNumberStart={questionNumberStart}
      options={resolvedOptions}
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
