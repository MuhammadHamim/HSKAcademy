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
  return resolveExerciseTitle(exercise, "Read And Choose Picture");
}

export function ReadChoosePictureRenderer({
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
    "read-choose-picture",
    {
      showQuestion: true,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  return (
    <ListenChoosePicturePractice
      exerciseId={exercise._id}
      title={resolveTitle(exercise)}
      subtitle="Read each sentence and select the matching picture (A-F)."
      questionNumberStart={questionNumberStart}
      options={options}
      questions={questions}
      activityLabelZh="看句子，选择与句子内容一致的图片"
      activityLabelEn="Choose the right picture for each sentence you read."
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
