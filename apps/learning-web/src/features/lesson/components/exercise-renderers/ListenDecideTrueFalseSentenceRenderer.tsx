import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  ListenDecideTrueFalseSentencePractice,
  type ListenDecideTrueFalseSentenceVisibility,
} from "../exercise-practice/ListenDecideTrueFalseSentencePractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import { resolveExerciseTitle } from "./shared";
import {
  resolveSentenceTrueFalseExample,
  resolveSentenceTrueFalseQuestions,
} from "./sentenceTrueFalse.shared";

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Listen And Decide True Or False");
}

export function ListenDecideTrueFalseSentenceRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const questions = useMemo(
    () =>
      resolveSentenceTrueFalseQuestions(exercise, "listen-true-false-sentence"),
    [exercise],
  );

  const exampleData = useMemo(
    () =>
      resolveSentenceTrueFalseExample(
        exercise,
        questions[0],
        "listen-true-false-sentence",
      ),
    [exercise, questions],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "listen-decide-true-false-sentence",
    {
      showQuestion: false,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const resolvedVisibility: ListenDecideTrueFalseSentenceVisibility = {
    showSentence: visibility.showQuestion,
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    showAnswers: visibility.showAnswers,
  };

  return (
    <ListenDecideTrueFalseSentencePractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Listen to the sentence and decide whether each statement is true or false."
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
        onAnswered(exercise._id, result.isCorrect, {
          ...result,
          answers: result.selectionsByQuestion,
        });
      }}
    />
  );
}
