import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  MatchSentencesPractice,
  type MatchSentencesOption,
  type MatchSentencesQuestion,
} from "../exercise-practice/MatchSentencesPractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import {
  resolveExerciseTitle,
  toArray as toItems,
  toChoiceId,
  toRecord,
  toText,
  type GenericRecord,
} from "./shared";

type GenericItem = GenericRecord | string;

type ResolvedPracticeData = {
  options: MatchSentencesOption[];
  questions: MatchSentencesQuestion[];
  exampleQuestion?: MatchSentencesQuestion;
  exampleAnswerOptionId?: string;
};

function normalizeChoiceId(value: unknown): string | undefined {
  const choiceId = toChoiceId(value);
  if (!choiceId) {
    return undefined;
  }

  const upper = choiceId;
  if (/^[A-Z]$/u.test(upper) || /^O\d+$/u.test(upper)) {
    return upper;
  }

  if (/^\d+$/u.test(upper)) {
    const numeric = Number(upper);
    if (numeric >= 1 && numeric <= 26) {
      return String.fromCharCode(64 + numeric);
    }
  }

  return upper;
}

function letterFromIndex(index: number): string {
  if (index >= 0 && index < 26) {
    return String.fromCharCode(65 + index);
  }

  return `O${index + 1}`;
}

function mapQuestion(
  exerciseId: string,
  value: unknown,
  index: number,
): MatchSentencesQuestion {
  const record = toRecord(value);

  return {
    id: toText(record?.id) ?? `${exerciseId}-match-q-${index + 1}`,
    order:
      typeof record?.order === "number" && Number.isFinite(record.order)
        ? Math.max(1, Math.trunc(record.order))
        : index + 1,
    textZh: toText(
      record?.zh ?? record?.textZh ?? record?.question ?? record?.left,
    ),
    textPinyin: toText(
      record?.textPinyin ??
        record?.questionPinyin ??
        record?.leftPinyin ??
        record?.pinyinZh ??
        record?.pinyin,
    ),
    textEnglish: toText(
      record?.en ??
        record?.textEn ??
        record?.textEnglish ??
        record?.english ??
        record?.questionEn ??
        record?.meaning ??
        record?.translation ??
        record?.leftEn ??
        record?.leftEnglish,
    ),
    correctOptionId: normalizeChoiceId(
      record?.answer ??
        record?.correctOptionId ??
        record?.correctAnswer ??
        record?.optionId,
    ),
  };
}

function mapOption(value: unknown, index: number): MatchSentencesOption {
  if (typeof value === "string") {
    return {
      id: letterFromIndex(index),
      textZh: toText(value),
      textEnglish: toText(value),
    };
  }

  const record = toRecord(value);

  return {
    id:
      normalizeChoiceId(record?.id ?? record?.order) ?? letterFromIndex(index),
    textZh: toText(
      record?.zh ??
        record?.textZh ??
        record?.text ??
        record?.right ??
        record?.en,
    ),
    textPinyin: toText(
      record?.textPinyin ??
        record?.rightPinyin ??
        record?.zhPinyin ??
        record?.pinyinZh ??
        record?.pinyin,
    ),
    textEnglish: toText(
      record?.en ??
        record?.textEn ??
        record?.textEnglish ??
        record?.english ??
        record?.meaning ??
        record?.translation ??
        record?.rightEn ??
        record?.rightEnglish ??
        record?.right,
    ),
  };
}

function sortByQuestionOrder(
  left: MatchSentencesQuestion,
  right: MatchSentencesQuestion,
) {
  return left.order - right.order;
}

function sortByOptionId(
  left: MatchSentencesOption,
  right: MatchSentencesOption,
) {
  return left.id.localeCompare(right.id);
}

function resolveCanonicalOrLegacyPayload(exercise: IExercise): {
  options: MatchSentencesOption[];
  questions: MatchSentencesQuestion[];
} {
  const payload = exercise as unknown as GenericRecord;
  const rawQuestions = toItems<GenericItem>(payload.questions);
  const rawOptions = toItems<GenericItem>(payload.options);

  const questions = rawQuestions
    .map((question, index) => mapQuestion(exercise._id, question, index))
    .sort(sortByQuestionOrder);

  const options = rawOptions
    .map((option, index) => mapOption(option, index))
    .sort(sortByOptionId);

  if (questions.length > 0 && options.length > 0) {
    return {
      options,
      questions,
    };
  }

  const pairs = Array.isArray(payload.pairs)
    ? (payload.pairs as GenericRecord[])
    : [];

  if (pairs.length === 0) {
    return {
      options,
      questions,
    };
  }

  return {
    questions: pairs.map((pair, index) => ({
      id: `${exercise._id}-match-pair-q-${index + 1}`,
      order: index + 1,
      textZh: toText(pair.left ?? pair.leftZh ?? pair.zh),
      textPinyin: toText(pair.leftPinyin ?? pair.zhPinyin ?? pair.pinyin),
      textEnglish: toText(
        pair.leftEn ?? pair.leftEnglish ?? pair.textEnglish ?? pair.meaning,
      ),
      correctOptionId: letterFromIndex(index),
    })),
    options: pairs.map((pair, index) => ({
      id: letterFromIndex(index),
      textZh: toText(pair.right ?? pair.rightZh ?? pair.en),
      textPinyin: toText(pair.rightPinyin),
      textEnglish: toText(
        pair.rightEn ??
          pair.rightEnglish ??
          pair.textEnglish ??
          pair.meaning ??
          pair.right,
      ),
    })),
  };
}

function resolveExplicitExample(exercise: IExercise): {
  exampleQuestion?: MatchSentencesQuestion;
  exampleAnswerOptionId?: string;
} {
  const payload = exercise as unknown as GenericRecord;
  const example = toRecord(payload.example);
  if (!example) {
    return {};
  }

  const explicitAnswer = normalizeChoiceId(
    example.answer ?? example.correctOptionId ?? example.optionId,
  );
  const answerFromQuestion = normalizeChoiceId(example.correctAnswer);

  return {
    exampleQuestion: {
      id: "example",
      order: 0,
      textZh: toText(
        example.zh ?? example.textZh ?? example.question ?? example.left,
      ),
      textPinyin: toText(
        example.textPinyin ?? example.questionPinyin ?? example.pinyin,
      ),
      textEnglish: toText(
        example.en ??
          example.textEnglish ??
          example.meaning ??
          example.translation,
      ),
    },
    exampleAnswerOptionId: explicitAnswer ?? answerFromQuestion,
  };
}

function resolvePracticeData(exercise: IExercise): ResolvedPracticeData {
  const payload = resolveCanonicalOrLegacyPayload(exercise);
  const explicit = resolveExplicitExample(exercise);

  if (explicit.exampleQuestion) {
    return {
      ...payload,
      exampleQuestion: explicit.exampleQuestion,
      exampleAnswerOptionId: explicit.exampleAnswerOptionId,
    };
  }

  const fallbackExample = payload.questions[0];
  if (!fallbackExample) {
    return payload;
  }

  return {
    options: payload.options,
    questions: payload.questions.slice(1),
    exampleQuestion: {
      ...fallbackExample,
      id: "example",
      order: 0,
    },
    exampleAnswerOptionId: fallbackExample.correctOptionId,
  };
}

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Match Sentences");
}

export function MatchSentencesRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const practiceData = useMemo(() => resolvePracticeData(exercise), [exercise]);
  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "match-sentences",
    {
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  return (
    <MatchSentencesPractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Left side shows example + questions. Right side is the A-F option bank."
      questionNumberStart={questionNumberStart}
      options={practiceData.options}
      questions={practiceData.questions}
      exampleQuestion={practiceData.exampleQuestion}
      exampleAnswerOptionId={practiceData.exampleAnswerOptionId}
      visibility={{
        showPinyin: visibility.showPinyin,
        showEnglish: visibility.showEnglish,
        showAnswers: visibility.showAnswers,
      }}
      onVisibilityChange={setVisibility}
      onSubmitResult={(result) => {
        onAnswered(exercise._id, result.isCorrect, {
          ...result,
          answers: result.assignmentsByQuestion,
        });
      }}
    />
  );
}
