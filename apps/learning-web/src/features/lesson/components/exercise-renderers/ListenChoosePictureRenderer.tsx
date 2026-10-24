import { useMemo } from "react";
import type { IExercise } from "@repo/types";
import { ListenChoosePicturePractice } from "../exercise-practice/ListenChoosePicturePractice";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import { resolveExerciseTitle } from "./shared";
import {
  resolvePictureChoiceOptions,
  resolvePictureChoiceQuestions,
} from "./pictureChoice.shared";

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Listen And Choose Picture");
}

export function ListenChoosePictureRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const options = useMemo(
    () => resolvePictureChoiceOptions(exercise),
    [exercise],
  );
  const questions = useMemo(
    () => resolvePictureChoiceQuestions(exercise),
    [exercise],
  );
  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "listen-choose-picture",
    {
      showQuestion: false,
      showPinyin: false,
      showEnglish: false,
    },
  );

  return (
    <ListenChoosePicturePractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      questionNumberStart={questionNumberStart}
      options={options}
      questions={questions}
      visibility={visibility}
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
