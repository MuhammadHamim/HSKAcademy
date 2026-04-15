import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  RearrangeWordsPractice,
  type RearrangeWordsVisibility,
} from "../exercise-practice/RearrangeWordsPractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import { resolveExerciseTitle } from "./shared";
import {
  resolveRearrangeWordsExample,
  resolveRearrangeWordsQuestions,
} from "./rearrangeWords.shared";

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Rearrange Sentences");
}

export function RearrangeSentencesRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const questions = useMemo(
    () =>
      resolveRearrangeWordsQuestions(exercise, "rearrange-sentences").map(
        (question) => ({
          ...question,
          sentenceZh:
            question.sentenceZh ?? "Arrange the sentence parts into order.",
        }),
      ),
    [exercise],
  );

  const exampleData = useMemo(
    () =>
      resolveRearrangeWordsExample(
        exercise,
        questions[0],
        "rearrange-sentences",
      ),
    [exercise, questions],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "rearrange-sentences",
    {
      showQuestion: true,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const resolvedVisibility: RearrangeWordsVisibility = {
    showSentence: visibility.showQuestion,
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    showAnswers: visibility.showAnswers,
  };

  return (
    <RearrangeWordsPractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Tap sentence fragments in sequence to build the correct sentence."
      questionNumberStart={questionNumberStart}
      questions={questions}
      exampleQuestion={exampleData.exampleQuestion}
      visibility={resolvedVisibility}
      variant="sentences"
      onVisibilityChange={(patch) => {
        const nextPatch: Partial<{
          showQuestion: boolean;
          showPinyin: boolean;
          showEnglish: boolean;
          showAnswers: boolean;
        }> = {};

        if (typeof patch.showSentence === "boolean") {
          nextPatch.showQuestion = patch.showSentence;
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
        onAnswered(exercise._id, result.isCorrect);
      }}
    />
  );
}
