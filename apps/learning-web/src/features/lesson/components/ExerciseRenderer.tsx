import { useMemo, useState } from "react";
import type { ReactElement } from "react";
import type {
  ExerciseType,
  IExercise,
  ExerciseChooseOptions,
  ExerciseFillBlanks,
  ExerciseMatchSentences,
  ExercisePictureChoice,
  ExerciseRearrangeWords,
  ExerciseTrueFalsePicture,
  ExerciseTrueFalseSentence,
} from "@repo/types";
import { AudioButton } from "./AudioButton";

type RendererProps = {
  exercise: IExercise;
  onAnswered: (exerciseId: string, correct: boolean) => void;
};

type Renderer = (props: RendererProps) => ReactElement;

function formatExampleAnswer(answer: unknown) {
  if (typeof answer === "boolean") {
    return answer ? "True" : "False";
  }

  if (typeof answer === "string" && answer.trim().length > 0) {
    return answer;
  }

  return null;
}

function ExerciseExamplePreview({
  example,
}: {
  example?: IExercise["example"];
}) {
  if (!example || typeof example !== "object") {
    return null;
  }

  const payload = example as Record<string, unknown>;
  const prompt =
    typeof payload.zh === "string"
      ? payload.zh
      : typeof payload.en === "string"
        ? payload.en
        : null;

  const words = Array.isArray(payload.words)
    ? (payload.words as Array<Record<string, unknown>>)
        .slice()
        .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
        .map((word) =>
          typeof word.zh === "string"
            ? word.zh
            : typeof word.en === "string"
              ? word.en
              : "",
        )
        .filter(Boolean)
    : [];

  const options = Array.isArray(payload.options)
    ? (payload.options as Array<Record<string, unknown>>)
        .map((option) => {
          const label =
            typeof option.zh === "string"
              ? option.zh
              : typeof option.en === "string"
                ? option.en
                : "";

          return {
            order:
              typeof option.order === "string"
                ? option.order
                : String(option.order ?? ""),
            label,
          };
        })
        .filter((option) => option.order && option.label)
    : [];

  const answer =
    formatExampleAnswer(payload.answer) ??
    (words.length ? words.join(" ") : null);

  if (!prompt && !words.length && !options.length && !answer) {
    return null;
  }

  return (
    <div
      className="row"
      style={{
        border: "1px dashed rgba(15, 23, 42, 0.25)",
        borderRadius: "0.5rem",
        background: "rgba(15, 23, 42, 0.03)",
      }}
    >
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <strong>Example</strong>
        {answer ? <span className="badge">Answer: {answer}</span> : null}
      </div>
      {prompt ? <div>{prompt}</div> : null}
      {words.length ? <div>{words.join(" ")}</div> : null}
      {options.length ? (
        <div className="toolbar" style={{ flexWrap: "wrap" }}>
          {options.map((option) => (
            <span
              key={`${option.order}-${option.label}`}
              className="badge"
              style={
                answer === option.order
                  ? { backgroundColor: "#16a34a", color: "#fff" }
                  : undefined
              }
            >
              {option.order}. {option.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ChoiceRenderer({ exercise, onAnswered }: RendererProps) {
  const ex = exercise as ExerciseChooseOptions | ExercisePictureChoice;
  const [selected, setSelected] = useState<string>("");
  const [submitted, setSubmitted] = useState(false);

  const correct = submitted && selected === ex.correctOptionId;

  return (
    <div className="row">
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <strong>
          {"question" in ex ? ex.question : ex.imagePrompt || ex.title.en}
        </strong>
        {"audioUrl" in ex ? (
          <AudioButton audioUrl={ex.audioUrl} fallbackText={ex.title.zh} />
        ) : null}
      </div>
      <div className="list">
        {ex.options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`exercise-option ${submitted ? (option.id === ex.correctOptionId ? "correct" : option.id === selected ? "wrong" : "") : ""}`}
            onClick={() => setSelected(option.id)}
          >
            {option.imageUrl ? (
              <img
                src={option.imageUrl}
                alt={option.text || option.id}
                style={{
                  width: "100%",
                  maxHeight: 110,
                  objectFit: "cover",
                  borderRadius: "0.5rem",
                }}
              />
            ) : null}
            <div>{option.text || option.id}</div>
          </button>
        ))}
      </div>
      <div className="toolbar">
        <button
          type="button"
          className="button primary"
          disabled={!selected}
          onClick={() => {
            const isCorrect = selected === ex.correctOptionId;
            setSubmitted(true);
            onAnswered(exercise._id, isCorrect);
          }}
        >
          Submit
        </button>
        {submitted ? (
          <span className="badge">{correct ? "Correct" : "Incorrect"}</span>
        ) : null}
      </div>
    </div>
  );
}

function TrueFalseRenderer({ exercise, onAnswered }: RendererProps) {
  const ex = exercise as ExerciseTrueFalseSentence | ExerciseTrueFalsePicture;
  const [value, setValue] = useState<boolean | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const prompt = "statement" in ex ? ex.statement : ex.title.en;

  return (
    <div className="row">
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <strong>{prompt}</strong>
        {"audioUrl" in ex ? (
          <AudioButton audioUrl={ex.audioUrl} fallbackText={ex.title.zh} />
        ) : null}
      </div>
      {"imageUrl" in ex && ex.imageUrl ? (
        <img
          src={ex.imageUrl}
          alt="exercise"
          style={{ width: "100%", maxWidth: 320, borderRadius: "0.5rem" }}
        />
      ) : null}
      <div className="toolbar">
        <button type="button" className="button" onClick={() => setValue(true)}>
          True
        </button>
        <button
          type="button"
          className="button"
          onClick={() => setValue(false)}
        >
          False
        </button>
        <button
          type="button"
          className="button primary"
          disabled={value === null}
          onClick={() => {
            const isCorrect = value === ex.isTrue;
            setSubmitted(true);
            onAnswered(exercise._id, isCorrect);
          }}
        >
          Submit
        </button>
      </div>
      {submitted ? (
        <span className="badge">
          {value === ex.isTrue ? "Correct" : "Incorrect"}
        </span>
      ) : null}
    </div>
  );
}

function FillBlanksRenderer({ exercise, onAnswered }: RendererProps) {
  const ex = exercise as ExerciseFillBlanks;
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const normalized = useMemo(() => answer.trim().toLowerCase(), [answer]);

  return (
    <div className="row">
      <strong>{ex.sentence}</strong>
      <div className="toolbar" style={{ flexWrap: "wrap" }}>
        {ex.options.map((option) => (
          <button
            key={option}
            type="button"
            className="button ghost"
            onClick={() => setAnswer(option)}
          >
            {option}
          </button>
        ))}
      </div>
      <input
        className="input"
        value={answer}
        placeholder="Type your answer"
        onChange={(event) => setAnswer(event.target.value)}
      />
      <div className="toolbar">
        <button
          type="button"
          className="button primary"
          onClick={() => {
            const isCorrect =
              normalized === ex.correctAnswer.trim().toLowerCase();
            setSubmitted(true);
            onAnswered(exercise._id, isCorrect);
          }}
        >
          Submit
        </button>
        {submitted ? (
          <span className="badge">
            {normalized === ex.correctAnswer.trim().toLowerCase()
              ? "Correct"
              : "Incorrect"}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function MatchSentencesRenderer({ exercise, onAnswered }: RendererProps) {
  const ex = exercise as ExerciseMatchSentences;
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="row">
      <strong>Match sentence pairs</strong>
      <div className="list">
        {ex.pairs.map((pair) => (
          <div
            key={pair.left}
            className="toolbar"
            style={{ justifyContent: "space-between" }}
          >
            <span>{pair.left}</span>
            <select
              className="select"
              value={mapping[pair.left] ?? ""}
              onChange={(event) => {
                setMapping((prev) => ({
                  ...prev,
                  [pair.left]: event.target.value,
                }));
              }}
            >
              <option value="">Select match</option>
              {ex.pairs.map((right) => (
                <option key={right.right} value={right.right}>
                  {right.right}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="button primary"
        onClick={() => {
          const isCorrect = ex.pairs.every(
            (pair) => mapping[pair.left] === pair.right,
          );
          setSubmitted(true);
          onAnswered(exercise._id, isCorrect);
        }}
      >
        Submit
      </button>
      {submitted ? <span className="badge">Submitted</span> : null}
    </div>
  );
}

function RearrangeWordsRenderer({ exercise, onAnswered }: RendererProps) {
  const ex = exercise as ExerciseRearrangeWords;
  const [arranged, setArranged] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const available = ex.words.filter(
    (word, idx) => !arranged.includes(`${word}-${idx}`),
  );

  return (
    <div className="row">
      <strong>Arrange the words into a correct sentence</strong>
      <div className="toolbar" style={{ flexWrap: "wrap" }}>
        {available.map((word, index) => (
          <button
            key={`${word}-${index}`}
            type="button"
            className="button ghost"
            onClick={() => setArranged((prev) => [...prev, `${word}-${index}`])}
          >
            {word}
          </button>
        ))}
      </div>
      <div className="row" style={{ minHeight: "60px" }}>
        {arranged.length
          ? arranged.map((item) => item.split("-")[0]).join(" ")
          : "Tap words in order"}
      </div>
      <div className="toolbar">
        <button
          type="button"
          className="button"
          onClick={() => setArranged([])}
        >
          Reset
        </button>
        <button
          type="button"
          className="button primary"
          onClick={() => {
            const arrangedWords = arranged.map((item) => item.split("-")[0]);
            const isCorrect =
              arrangedWords.join(" ") === ex.correctOrder.join(" ");
            setSubmitted(true);
            onAnswered(exercise._id, isCorrect);
          }}
        >
          Submit
        </button>
      </div>
      {submitted ? <span className="badge">Submitted</span> : null}
    </div>
  );
}

const EXERCISE_RENDERERS: Record<ExerciseType, Renderer> = {
  "listen-choose-picture": ChoiceRenderer,
  "listen-decide-true-false-picture": TrueFalseRenderer,
  "listen-decide-true-false-sentence": TrueFalseRenderer,
  "listen-choose-options": ChoiceRenderer,
  "read-choose-picture": ChoiceRenderer,
  "read-decide-true-false-sentence": TrueFalseRenderer,
  "read-choose-options": ChoiceRenderer,
  "fill-the-blanks": FillBlanksRenderer,
  "match-sentences": MatchSentencesRenderer,
  "rearrange-words": RearrangeWordsRenderer,
  "choose-right-answers": ChoiceRenderer,
};

export function ExerciseRenderer(props: RendererProps) {
  const RendererComponent = EXERCISE_RENDERERS[props.exercise.type];
  return (
    <>
      <ExerciseExamplePreview example={props.exercise.example} />
      <RendererComponent {...props} />
    </>
  );
}
