import { useState } from "react";
import type { IExercise } from "@repo/types";
import { FillTheBlanksRenderer } from "./exercise-renderers/FillTheBlanksRenderer";
import { ListenChoosePictureRenderer } from "./exercise-renderers/ListenChoosePictureRenderer";
import { ListenChooseOptionsRenderer } from "./exercise-renderers/ListenChooseOptionsRenderer";
import { ListenDecideTrueFalsePictureRenderer } from "./exercise-renderers/ListenDecideTrueFalsePictureRenderer";
import { ListenDecideTrueFalseSentenceRenderer } from "./exercise-renderers/ListenDecideTrueFalseSentenceRenderer";
import { MatchSentencesRenderer } from "./exercise-renderers/MatchSentencesRenderer";
import { ChooseRightAnswersRenderer } from "./exercise-renderers/ChooseRightAnswersRenderer";
import { ReadChoosePictureRenderer } from "./exercise-renderers/ReadChoosePictureRenderer";
import { ReadDecideTrueFalseSentenceRenderer } from "./exercise-renderers/ReadDecideTrueFalseSentenceRenderer";
import { RearrangeWordsRenderer } from "./exercise-renderers/RearrangeWordsRenderer";
import type { ExerciseRendererProps } from "./exercise-renderers/types";

function UnsupportedExerciseRenderer({
  exercise,
  onAnswered,
}: ExerciseRendererProps) {
  const [submitted, setSubmitted] = useState(false);

  return (
    <section className="grid gap-2 rounded-md border border-amber-200 bg-amber-50/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-sm font-bold text-amber-900">
          {exercise.title.en || exercise.title.zh || "Exercise"}
        </strong>
        <span className="rounded-md border border-amber-300 bg-white px-2 py-1 text-xs font-semibold text-amber-800">
          {exercise.type}
        </span>
      </div>

      <p className="text-sm text-amber-900">
        This exercise type is available in content data but does not have a
        dedicated learner renderer yet.
      </p>

      <button
        type="button"
        className="inline-flex h-9 w-fit items-center justify-center rounded-md border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
        onClick={() => {
          setSubmitted(true);
          onAnswered(exercise._id, true);
        }}
      >
        {submitted ? "Marked Complete" : "Mark Complete"}
      </button>
    </section>
  );
}

export function ExerciseRenderer(props: ExerciseRendererProps) {
  const { exercise } = props;

  if (exercise.type === "fill-the-blanks") {
    return <FillTheBlanksRenderer {...props} />;
  }

  if (exercise.type === "match-sentences") {
    return <MatchSentencesRenderer {...props} />;
  }

  if (exercise.type === "choose-right-answers") {
    return <ChooseRightAnswersRenderer {...props} />;
  }

  if (exercise.type === "rearrange-words") {
    return <RearrangeWordsRenderer {...props} />;
  }

  if (exercise.type === "listen-choose-options") {
    return <ListenChooseOptionsRenderer {...props} />;
  }

  if (exercise.type === "listen-decide-true-false-sentence") {
    return <ListenDecideTrueFalseSentenceRenderer {...props} />;
  }

  if (exercise.type === "listen-decide-true-false-picture") {
    return <ListenDecideTrueFalsePictureRenderer {...props} />;
  }

  if (exercise.type === "listen-choose-picture") {
    return <ListenChoosePictureRenderer {...props} />;
  }

  if (exercise.type === "read-choose-picture") {
    return <ReadChoosePictureRenderer {...props} />;
  }

  if (exercise.type === "read-decide-true-false-sentence") {
    return <ReadDecideTrueFalseSentenceRenderer {...props} />;
  }

  return <UnsupportedExerciseRenderer {...props} />;
}
