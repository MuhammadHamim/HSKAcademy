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
  exercise,
}: {
  example?: IExercise["example"];
  exercise: IExercise;
}) {
  if (!example || typeof example !== "object") {
    return null;
  }

  const payload = example as Record<string, unknown>;
  const exercisePayload = exercise as unknown as Record<string, unknown>;
  const getText = (value: unknown) => {
    if (typeof value !== "string") {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  };

  const prompt =
    getText(payload.zh) ??
    getText(payload.en) ??
    getText(payload.question) ??
    getText(payload.statement);

  const contextLines = [
    getText(payload.sentenceZh),
    getText(payload.sentenceEn),
    getText(payload.passageZh),
    getText(payload.passageEn),
  ]
    .filter((line): line is string => Boolean(line))
    .filter((line, index, all) => all.indexOf(line) === index)
    .filter((line) => line !== prompt);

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

  const optionsSource = Array.isArray(payload.options)
    ? (payload.options as Array<Record<string, unknown> | string>)
    : Array.isArray(exercisePayload.options)
      ? (exercisePayload.options as Array<Record<string, unknown> | string>)
      : [];

  const options = optionsSource.length
    ? optionsSource
        .map((option) => {
          if (typeof option === "string") {
            return {
              order: "",
              label: option.trim(),
            };
          }

          const label =
            getText(option.zh) ??
            getText(option.text) ??
            getText(option.en) ??
            "";
          const orderRaw = option.order ?? option.id;
          const order =
            typeof orderRaw === "string"
              ? orderRaw.trim()
              : String(orderRaw ?? "").trim();

          return {
            order,
            label,
          };
        })
        .map((option, index) =>
          option.order
            ? option
            : {
                ...option,
                order: String.fromCharCode(65 + index),
              },
        )
        .filter((option) => option.order && option.label)
    : [];

  const answer =
    formatExampleAnswer(payload.answer) ??
    (words.length ? words.join(" ") : null);

  if (
    !prompt &&
    !contextLines.length &&
    !words.length &&
    !options.length &&
    !answer
  ) {
    return null;
  }

  return (
    <div className="row exercise-preview">
      <div className="toolbar toolbar-space-between">
        <strong className="lesson-label">Example</strong>
        {answer ? <span className="badge">Answer: {answer}</span> : null}
      </div>
      {contextLines.map((line) => (
        <p key={line} className="lesson-copy">
          {line}
        </p>
      ))}
      {prompt ? <p className="lesson-copy-strong">{prompt}</p> : null}
      {words.length ? <p className="lesson-copy">{words.join(" ")}</p> : null}
      {options.length ? (
        <div className="toolbar toolbar-wrap">
          {options.map((option) => (
            <span
              key={`${option.order}-${option.label}`}
              className={`badge ${answer === option.order ? "exercise-option-badge-correct" : ""}`}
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
      <div className="toolbar toolbar-space-between">
        <p className="lesson-question">
          {"question" in ex ? ex.question : ex.imagePrompt || ex.title.en}
        </p>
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
                className="exercise-option-image"
              />
            ) : null}
            <div className="lesson-copy">{option.text || option.id}</div>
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
      <div className="toolbar toolbar-space-between">
        <p className="lesson-question">{prompt}</p>
        {"audioUrl" in ex ? (
          <AudioButton audioUrl={ex.audioUrl} fallbackText={ex.title.zh} />
        ) : null}
      </div>
      {"imageUrl" in ex && ex.imageUrl ? (
        <img src={ex.imageUrl} alt="exercise" className="exercise-media" />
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
      <p className="lesson-question">{ex.sentence}</p>
      <div className="toolbar toolbar-wrap">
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
      <p className="lesson-question">Match sentence pairs</p>
      <div className="list">
        {ex.pairs.map((pair) => (
          <div key={pair.left} className="toolbar toolbar-space-between">
            <span className="lesson-copy">{pair.left}</span>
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
      <p className="lesson-question">
        Arrange the words into a correct sentence
      </p>
      <div className="toolbar toolbar-wrap">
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
      <div className="row exercise-arranged-row">
        <span className="lesson-copy-strong">
          {arranged.length
            ? arranged.map((item) => item.split("-")[0]).join(" ")
            : "Tap words in order"}
        </span>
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
  const previewExample = useMemo(() => {
    const rawExample = props.exercise.example;

    const hasRenderableExample = (candidate: IExercise["example"]) => {
      if (
        !candidate ||
        typeof candidate !== "object" ||
        Array.isArray(candidate)
      ) {
        return false;
      }

      const record = candidate as Record<string, unknown>;
      const hasText = [
        record.zh,
        record.en,
        record.question,
        record.statement,
        record.sentenceZh,
        record.sentenceEn,
        record.passageZh,
        record.passageEn,
      ].some((value) => typeof value === "string" && value.trim().length > 0);

      const hasWords = Array.isArray(record.words)
        ? record.words.some((word) => {
            const wordRecord =
              word && typeof word === "object" && !Array.isArray(word)
                ? (word as Record<string, unknown>)
                : null;
            if (!wordRecord) {
              return false;
            }

            return [wordRecord.zh, wordRecord.en].some(
              (value) => typeof value === "string" && value.trim().length > 0,
            );
          })
        : false;

      const hasOptions = Array.isArray(record.options)
        ? record.options.some((option) => {
            if (typeof option === "string") {
              return option.trim().length > 0;
            }

            const optionRecord =
              option && typeof option === "object" && !Array.isArray(option)
                ? (option as Record<string, unknown>)
                : null;

            if (!optionRecord) {
              return false;
            }

            return [optionRecord.zh, optionRecord.en, optionRecord.text].some(
              (value) => typeof value === "string" && value.trim().length > 0,
            );
          })
        : false;

      const hasAnswer =
        typeof record.answer === "boolean" ||
        (typeof record.answer === "string" && record.answer.trim().length > 0);

      return hasText || hasWords || hasOptions || hasAnswer;
    };

    if (hasRenderableExample(rawExample)) {
      return rawExample;
    }

    const exercisePayload = props.exercise as unknown as Record<
      string,
      unknown
    >;

    if (props.exercise.type === "match-sentences") {
      const pairs = Array.isArray(exercisePayload.pairs)
        ? (exercisePayload.pairs as Array<Record<string, unknown>>)
        : [];
      const firstPair = pairs[0];
      const firstLeft = String(firstPair?.left ?? "").trim();
      const firstRight = String(firstPair?.right ?? "").trim();

      const optionEntries = Array.isArray(exercisePayload.options)
        ? (exercisePayload.options as Array<Record<string, unknown> | string>)
            .map((option, index) => {
              if (typeof option === "string") {
                const label = option.trim();
                return {
                  order: String.fromCharCode(65 + index),
                  label,
                };
              }

              const order = String(option.order ?? option.id ?? "")
                .trim()
                .toUpperCase();
              const label = String(
                option.zh ?? option.text ?? option.en ?? "",
              ).trim();

              return {
                order,
                label,
              };
            })
            .filter((option) => option.order && option.label)
        : [];

      const answerOrder =
        optionEntries.find((option) => option.label === firstRight)?.order ??
        "";

      if (!firstLeft && !firstRight && optionEntries.length === 0) {
        return rawExample;
      }

      return {
        zh: firstLeft || firstRight,
        en: firstLeft || firstRight,
        pinyin: "",
        order: 0,
        answer: answerOrder || undefined,
        options: optionEntries.map((option) => ({
          order: option.order,
          zh: option.label,
          en: option.label,
          pinyin: "",
        })),
      } as IExercise["example"];
    }

    if (props.exercise.type === "fill-the-blanks") {
      const sentence = String(exercisePayload.sentence ?? "").trim();
      const answer = String(exercisePayload.correctAnswer ?? "").trim();
      if (!sentence && !answer) {
        return rawExample;
      }

      return {
        zh: sentence,
        en: sentence,
        pinyin: "",
        order: 0,
        answer,
      } as IExercise["example"];
    }

    return rawExample;
  }, [props.exercise]);

  return (
    <>
      <ExerciseExamplePreview
        example={previewExample}
        exercise={props.exercise}
      />
      <RendererComponent {...props} />
    </>
  );
}
