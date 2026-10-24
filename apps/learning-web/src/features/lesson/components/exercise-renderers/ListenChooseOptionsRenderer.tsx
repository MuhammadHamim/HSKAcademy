import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  ListenChooseOptionsPractice,
  type ListenChooseOptionsOption,
  type ListenChooseOptionsQuestion,
} from "../exercise-practice/ListenChooseOptionsPractice";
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
  left: ListenChooseOptionsOption,
  right: ListenChooseOptionsOption,
) {
  const [leftGroup, leftValue] = choiceSortValue(left.id);
  const [rightGroup, rightValue] = choiceSortValue(right.id);
  if (leftGroup !== rightGroup) {
    return leftGroup - rightGroup;
  }

  return leftValue.localeCompare(rightValue);
}

function resolveOptionsFromUnknown(
  value: unknown,
): ListenChooseOptionsOption[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const optionById = new Map<string, ListenChooseOptionsOption>();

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

    const id = toChoiceId(option.order ?? option.id) ?? fallbackChoiceId(index);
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
  options: ListenChooseOptionsOption[],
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

function resolveQuestions(exercise: IExercise): ListenChooseOptionsQuestion[] {
  const payload = exercise as unknown as GenericRecord;
  const rootOptions = resolveOptionsFromUnknown(payload.options);

  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    const mapped: ListenChooseOptionsQuestion[] = [];

    payload.questions.forEach((entry, index) => {
      const question = toRecord(entry);
      if (!question) {
        return;
      }

      const options = resolveOptionsFromUnknown(question.options);
      const resolvedOptions = options.length > 0 ? options : rootOptions;
      if (resolvedOptions.length === 0) {
        return;
      }

      const rawAnswer = toText(
        question.answer ?? question.correctOptionId ?? question.correctAnswer,
      );

      mapped.push({
        id: `${exercise._id}-listen-options-q-${index + 1}`,
        order: toPositiveOrder(question.order, index + 1),
        passageZh: toText(
          question.passageZh ?? question.passage ?? question.contextZh,
        ),
        passagePinyin: toText(
          question.passagePinyin ??
            question.passageZhPinyin ??
            question.contextPinyin,
        ),
        passageEnglish: toText(
          question.passageEn ?? question.passageEnglish ?? question.contextEn,
        ),
        promptZh: toText(
          question.zh ??
            question.question ??
            question.questionZh ??
            question.statement,
        ),
        promptPinyin: toText(
          question.questionPinyin ?? question.sentencePinyin ?? question.pinyin,
        ),
        promptEnglish: toText(
          question.en ??
            question.questionEn ??
            question.textEnglish ??
            question.meaning ??
            question.translation,
        ),
        options: resolvedOptions,
        correctOptionId: resolveAnswerOptionId(rawAnswer, resolvedOptions),
      });
    });

    mapped.sort((left, right) => left.order - right.order);

    if (mapped.length > 0) {
      return mapped;
    }
  }

  const fallbackPromptZh = toText(payload.question ?? payload.zh);
  const fallbackPromptPinyin = toText(
    payload.questionPinyin ?? payload.sentencePinyin ?? payload.pinyin,
  );
  const fallbackPromptEnglish = toText(payload.questionEn ?? payload.en);
  if (!fallbackPromptZh && !fallbackPromptEnglish && rootOptions.length === 0) {
    return [];
  }

  return [
    {
      id: `${exercise._id}-listen-options-q-1`,
      order: 1,
      passageZh: toText(payload.passageZh),
      passagePinyin: toText(payload.passagePinyin),
      passageEnglish: toText(payload.passageEn),
      promptZh: fallbackPromptZh,
      promptPinyin: fallbackPromptPinyin,
      promptEnglish: fallbackPromptEnglish,
      options: rootOptions,
      correctOptionId: resolveAnswerOptionId(
        toText(payload.correctOptionId),
        rootOptions,
      ),
    },
  ];
}

function resolveExample(
  exercise: IExercise,
  fallbackOptions: ListenChooseOptionsOption[],
): {
  exampleQuestion?: ListenChooseOptionsQuestion;
  exampleAnswerOptionId?: string;
} {
  const payload = exercise as unknown as GenericRecord;
  const example = toRecord(payload.example);
  if (!example) {
    return {};
  }

  const options = resolveOptionsFromUnknown(example.options);
  const resolvedOptions = options.length > 0 ? options : fallbackOptions;
  const rawAnswer = toText(
    example.answer ?? example.correctOptionId ?? example.correctAnswer,
  );
  const resolvedAnswer = resolveAnswerOptionId(rawAnswer, resolvedOptions);

  return {
    exampleQuestion: {
      id: `${exercise._id}-listen-options-example`,
      order: 0,
      passageZh: toText(
        example.passageZh ?? example.passage ?? example.contextZh,
      ),
      passagePinyin: toText(
        example.passagePinyin ??
          example.passageZhPinyin ??
          example.contextPinyin,
      ),
      passageEnglish: toText(
        example.passageEn ?? example.passageEnglish ?? example.contextEn,
      ),
      promptZh: toText(
        example.zh ??
          example.question ??
          example.questionZh ??
          example.statement,
      ),
      promptPinyin: toText(
        example.questionPinyin ?? example.sentencePinyin ?? example.pinyin,
      ),
      promptEnglish: toText(
        example.en ??
          example.questionEn ??
          example.textEnglish ??
          example.meaning ??
          example.translation,
      ),
      options: resolvedOptions,
      correctOptionId: resolvedAnswer,
    },
    exampleAnswerOptionId: resolvedAnswer,
  };
}

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Listen And Choose Options");
}

export function ListenChooseOptionsRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const questions = useMemo(() => resolveQuestions(exercise), [exercise]);

  const fallbackExampleOptions = useMemo(() => {
    if (questions.length > 0) {
      return questions[0]?.options ?? [];
    }

    const payload = exercise as unknown as GenericRecord;
    return resolveOptionsFromUnknown(payload.options);
  }, [exercise, questions]);

  const exampleData = useMemo(
    () => resolveExample(exercise, fallbackExampleOptions),
    [exercise, fallbackExampleOptions],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "listen-choose-options",
    {
      showQuestion: false,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const resolvedVisibility = {
    showPassage: visibility.showQuestion,
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    showAnswers: visibility.showAnswers,
  };

  return (
    <ListenChooseOptionsPractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Listen to the audio, then choose the right option (A-C) for each question."
      questionNumberStart={questionNumberStart}
      questions={questions}
      exampleQuestion={exampleData.exampleQuestion}
      exampleAnswerOptionId={exampleData.exampleAnswerOptionId}
      visibility={resolvedVisibility}
      onVisibilityChange={(patch) => {
        const nextPatch: Partial<{
          showQuestion: boolean;
          showPinyin: boolean;
          showEnglish: boolean;
          showAnswers: boolean;
        }> = {};

        if (typeof patch.showPassage === "boolean") {
          nextPatch.showQuestion = patch.showPassage;
        }

        if (typeof patch.showPinyin === "boolean") {
          nextPatch.showPinyin = patch.showPinyin;
        }

        if (typeof patch.showEnglish === "boolean") {
          nextPatch.showEnglish = patch.showEnglish;
        }

        if (typeof patch.showAnswers === "boolean") {
          nextPatch.showAnswers = patch.showAnswers;
        }

        setVisibility(nextPatch);
      }}
      onSubmitResult={(result) => {
        onAnswered(exercise._id, result.isCorrect, {
          ...result,
          answers: result.selectionsByQuestion,
        });
      }}
    />
  );
}
