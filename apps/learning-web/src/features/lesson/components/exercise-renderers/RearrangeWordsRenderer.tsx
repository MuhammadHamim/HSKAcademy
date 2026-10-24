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
  return resolveExerciseTitle(exercise, "Rearrange Words");
}

export function RearrangeWordsRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const questions = useMemo(
    () => resolveRearrangeWordsQuestions(exercise),
    [exercise],
  );

  const exampleData = useMemo(
    () => resolveRearrangeWordsExample(exercise, questions[0]),
    [exercise, questions],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "rearrange-words",
    {
      showQuestion: false,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const resolvedVisibility: RearrangeWordsVisibility = {
    showSentence: false,
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    showAnswers: visibility.showAnswers,
  };

  return (
    <RearrangeWordsPractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Tap words in sequence to build the correct sentence."
      questionNumberStart={questionNumberStart}
      questions={questions}
      exampleQuestion={exampleData.exampleQuestion}
      visibility={resolvedVisibility}
      variant="words"
      onVisibilityChange={(patch) => {
        const nextPatch: Partial<{
          showQuestion: boolean;
          showPinyin: boolean;
          showEnglish: boolean;
          showAnswers: boolean;
        }> = {};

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
          answers: Object.fromEntries(
            Object.entries(result.arrangedByQuestion).map(([key, words]) => [
              key,
              words.join(" "),
            ]),
          ),
        });
      }}
    />
  );
}
