import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import {
  ReadChoosePicturePractice,
  type ReadChoosePictureVisibility,
} from "../exercise-practice/ReadChoosePicturePractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import { resolveExerciseTitle } from "./shared";
import {
  resolvePictureChoiceExample,
  resolvePictureChoiceOptions,
  resolvePictureChoiceQuestions,
} from "./pictureChoice.shared";

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Read And Choose Picture");
}

export function ReadChoosePictureRenderer({
  exercise,
  onAnswered,
}: ExerciseRendererProps) {
  const options = useMemo(
    () => resolvePictureChoiceOptions(exercise),
    [exercise],
  );
  const questions = useMemo(
    () => resolvePictureChoiceQuestions(exercise),
    [exercise],
  );

  const exampleData = useMemo(
    () => resolvePictureChoiceExample(exercise, questions[0], "read-picture"),
    [exercise, questions],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "read-choose-picture",
    {
      showQuestion: true,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const resolvedVisibility: ReadChoosePictureVisibility = {
    showQuestion: visibility.showQuestion,
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    showAnswers: visibility.showAnswers,
  };

  return (
    <ReadChoosePicturePractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Read each sentence and select the matching picture (A-F)."
      options={options}
      questions={questions}
      exampleQuestion={exampleData.exampleQuestion}
      exampleAnswerOptionId={exampleData.exampleAnswerOptionId}
      visibility={resolvedVisibility}
      onVisibilityChange={setVisibility}
      onSubmitResult={(result) => {
        onAnswered(exercise._id, result.isCorrect);
      }}
    />
  );
}
