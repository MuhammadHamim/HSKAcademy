import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  ListenDecideTrueFalsePicturePractice,
  type ListenDecideTrueFalsePictureQuestion,
  type ListenDecideTrueFalsePictureVisibility,
} from "../exercise-practice/ListenDecideTrueFalsePicturePractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import {
  resolveExerciseTitle,
  toPositiveOrder,
  toRecord,
  toText,
  toTrueFalseChoiceId,
  type TrueFalseChoiceId,
  type GenericRecord,
} from "./shared";

function toQuestion(
  exercise: IExercise,
  questionRecord: GenericRecord,
  index: number,
): ListenDecideTrueFalsePictureQuestion {
  return {
    id:
      toText(questionRecord.id) ??
      `${exercise._id}-listen-true-false-picture-q-${index + 1}`,
    order: toPositiveOrder(questionRecord.order, index + 1),
    imageUrl: toText(
      questionRecord.picture ??
        questionRecord.imageUrl ??
        questionRecord.image ??
        questionRecord.url,
    ),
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
    correctChoiceId: toTrueFalseChoiceId(
      questionRecord.answer ??
        questionRecord.isTrue ??
        questionRecord.correctAnswer,
    ),
  };
}

function hasRenderableQuestion(
  question: ListenDecideTrueFalsePictureQuestion,
): boolean {
  return Boolean(
    question.imageUrl ||
    question.statementZh ||
    question.statementPinyin ||
    question.statementEnglish,
  );
}

function resolveQuestions(
  exercise: IExercise,
): ListenDecideTrueFalsePictureQuestion[] {
  const payload = exercise as unknown as GenericRecord;

  if (Array.isArray(payload.questions) && payload.questions.length > 0) {
    const mapped: ListenDecideTrueFalsePictureQuestion[] = [];

    payload.questions.forEach((entry, index) => {
      const question = toRecord(entry);
      if (!question) {
        return;
      }

      const parsed = toQuestion(exercise, question, index);
      if (!hasRenderableQuestion(parsed)) {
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
    id: `${exercise._id}-listen-true-false-picture-q-1`,
    order: 1,
    imageUrl: toText(payload.picture ?? payload.imageUrl ?? payload.image),
    statementZh: toText(payload.statement ?? payload.question ?? payload.zh),
    statementPinyin: toText(payload.questionPinyin ?? payload.pinyin),
    statementEnglish: toText(
      payload.en ?? payload.questionEn ?? payload.meaning,
    ),
    correctChoiceId: toTrueFalseChoiceId(
      payload.isTrue ?? payload.answer ?? payload.correctAnswer,
    ),
  } satisfies ListenDecideTrueFalsePictureQuestion;

  return hasRenderableQuestion(fallback) ? [fallback] : [];
}

function resolveExample(
  exercise: IExercise,
  fallbackQuestion: ListenDecideTrueFalsePictureQuestion | undefined,
): {
  exampleQuestion?: ListenDecideTrueFalsePictureQuestion;
  exampleAnswerChoiceId?: TrueFalseChoiceId;
} {
  const payload = exercise as unknown as GenericRecord;
  const exampleRecord = toRecord(payload.example);

  if (!exampleRecord) {
    return fallbackQuestion
      ? {
          exampleQuestion: {
            ...fallbackQuestion,
            id: `${exercise._id}-listen-true-false-picture-example`,
            order: 0,
          },
          exampleAnswerChoiceId: fallbackQuestion.correctChoiceId,
        }
      : {};
  }

  const resolvedOrder = toPositiveOrder(exampleRecord.order, 0);
  const parsed = {
    ...toQuestion(exercise, exampleRecord, 0),
    id: `${exercise._id}-listen-true-false-picture-example`,
    order: resolvedOrder,
  };

  if (!hasRenderableQuestion(parsed) && fallbackQuestion) {
    return {
      exampleQuestion: {
        ...fallbackQuestion,
        id: `${exercise._id}-listen-true-false-picture-example`,
        order: 0,
      },
      exampleAnswerChoiceId: fallbackQuestion.correctChoiceId,
    };
  }

  return {
    exampleQuestion: parsed,
    exampleAnswerChoiceId: parsed.correctChoiceId,
  };
}

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Listen And Decide True Or False");
}

export function ListenDecideTrueFalsePictureRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const questions = useMemo(() => resolveQuestions(exercise), [exercise]);

  const exampleData = useMemo(
    () => resolveExample(exercise, questions[0]),
    [exercise, questions],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "listen-decide-true-false-picture",
    {
      showQuestion: false,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const resolvedVisibility: ListenDecideTrueFalsePictureVisibility = {
    showQuestion: visibility.showQuestion,
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    showAnswers: visibility.showAnswers,
  };

  return (
    <ListenDecideTrueFalsePicturePractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Look at each picture and decide whether the statement is true or false."
      questionNumberStart={questionNumberStart}
      questions={questions}
      exampleQuestion={exampleData.exampleQuestion}
      exampleAnswerChoiceId={exampleData.exampleAnswerChoiceId}
      visibility={resolvedVisibility}
      onVisibilityChange={(patch) => {
        const nextPatch: Partial<{
          showQuestion: boolean;
          showPinyin: boolean;
          showEnglish: boolean;
          showAnswers: boolean;
        }> = {};

        if (typeof patch.showQuestion === "boolean") {
          nextPatch.showQuestion = patch.showQuestion;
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
