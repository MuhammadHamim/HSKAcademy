import { useEffect, useMemo, useState } from "react";
import type { IExercise } from "@repo/types";
import {
  LocalizedTextStack,
  PracticeHeader,
  PracticeResultWatermark,
  combineClasses,
  getPracticePairTheme,
  resolveSecondaryLines,
} from "../exercise-practice/shared";
import { useExerciseTypeVisibility } from "@/stores/exerciseRendererPreferences.store";
import type { ExerciseRendererProps } from "./types";
import {
  resolveExerciseTitle,
  toArray,
  toPositiveOrder,
  toRecord,
  toText,
  type GenericRecord,
} from "./shared";

type PictureToSentenceWord = {
  zh: string;
  pinyin?: string;
  en?: string;
};

type PictureToSentenceQuestion = {
  id: string;
  order: number;
  picture: string;
  word: PictureToSentenceWord;
  sentenceZh: string;
  sentencePinyin?: string;
  sentenceEn?: string;
};

const DISPLAYABLE_IMAGE_URL_PATTERN = /^(https?:\/\/|data:image\/|blob:)/i;
const SENTENCE_MATCH_NORMALIZER_PATTERN =
  /[\s\u3000.,!?;:'"`~!@#$%^&*()_+\-=\[\]{}<>\\/|，。！？；：、“”‘’（）【】《》、]+/g;

function resolveTitle(exercise: IExercise): string {
  return resolveExerciseTitle(exercise, "Picture To Sentence");
}

function resolveWordFromRecord(
  record: GenericRecord,
): PictureToSentenceWord | null {
  const directWord = toRecord(record.word);
  if (directWord) {
    const directZh = toText(directWord.zh) ?? toText(directWord.wordZh);
    if (directZh) {
      return {
        zh: directZh,
        pinyin: toText(directWord.pinyin) ?? toText(directWord.wordPinyin),
        en: toText(directWord.en) ?? toText(directWord.wordEnglish),
      };
    }
  }

  const directZh =
    toText(record.wordZh) ??
    toText(record.word) ??
    toText(record.zh) ??
    toText(record.keywordZh);

  if (directZh) {
    return {
      zh: directZh,
      pinyin:
        toText(record.wordPinyin) ??
        toText(record.pinyin) ??
        toText(record.keywordPinyin),
      en:
        toText(record.wordEnglish) ??
        toText(record.wordEn) ??
        toText(record.en) ??
        toText(record.keywordEnglish),
    };
  }

  const words = toArray(record.words)
    .map((entry) => toRecord(entry))
    .filter((entry): entry is GenericRecord => Boolean(entry));

  if (words.length > 0) {
    const firstWord = words[0] as GenericRecord;
    const firstZh = toText(firstWord.zh) ?? toText(firstWord.wordZh);

    if (firstZh) {
      return {
        zh: firstZh,
        pinyin: toText(firstWord.pinyin) ?? toText(firstWord.wordPinyin),
        en: toText(firstWord.en) ?? toText(firstWord.wordEnglish),
      };
    }
  }

  return null;
}

function toQuestionFromRecord(args: {
  exerciseId: string;
  keyPrefix: string;
  fallbackIndex: number;
  record: GenericRecord;
}): PictureToSentenceQuestion | null {
  const { exerciseId, keyPrefix, fallbackIndex, record } = args;

  const word = resolveWordFromRecord(record);
  const sentenceZh =
    toText(record.sentenceZh) ??
    toText(record.answerZh) ??
    toText(record.answer) ??
    toText(record.sentence) ??
    word?.zh;

  if (!word?.zh || !sentenceZh) {
    return null;
  }

  const picture =
    toText(record.picture) ??
    toText(record.pictureUrl) ??
    toText(record.image) ??
    toText(record.imageUrl) ??
    toText(record.url) ??
    toText(record.pictureReference) ??
    "";

  const order = toPositiveOrder(record.order, fallbackIndex + 1);

  return {
    id: `${exerciseId}-${keyPrefix}-q-${fallbackIndex + 1}`,
    order,
    picture,
    word,
    sentenceZh,
    sentencePinyin:
      toText(record.sentencePinyin) ?? toText(record.answerPinyin),
    sentenceEn:
      toText(record.sentenceEn) ??
      toText(record.sentenceEnglish) ??
      toText(record.answerEnglish),
  };
}

function resolveQuestionsFromPayload(
  exercise: IExercise,
): PictureToSentenceQuestion[] {
  const payload = exercise as unknown as GenericRecord;

  return toArray(payload.questions)
    .map((entry, index) => {
      const record = toRecord(entry);
      if (!record) {
        return null;
      }

      return toQuestionFromRecord({
        exerciseId: exercise._id,
        keyPrefix: "picture-to-sentence",
        fallbackIndex: index,
        record,
      });
    })
    .filter((question): question is PictureToSentenceQuestion =>
      Boolean(question),
    )
    .sort((left, right) => left.order - right.order);
}

function resolveExampleFromPayload(
  exercise: IExercise,
): PictureToSentenceQuestion | null {
  const payload = exercise as unknown as GenericRecord;

  const examples = toArray(payload.examples)
    .map((entry, index) => {
      const record = toRecord(entry);
      if (!record) {
        return null;
      }

      return toQuestionFromRecord({
        exerciseId: exercise._id,
        keyPrefix: "picture-to-sentence-example",
        fallbackIndex: index,
        record,
      });
    })
    .filter((question): question is PictureToSentenceQuestion =>
      Boolean(question),
    );

  const firstExample = examples[0];
  if (firstExample) {
    return {
      ...firstExample,
      id: `${exercise._id}-picture-to-sentence-example`,
      order: 0,
    };
  }

  const singleExampleRecord = toRecord(payload.example);
  if (!singleExampleRecord) {
    return null;
  }

  const singleExample = toQuestionFromRecord({
    exerciseId: exercise._id,
    keyPrefix: "picture-to-sentence-example",
    fallbackIndex: 0,
    record: singleExampleRecord,
  });

  if (!singleExample) {
    return null;
  }

  return {
    ...singleExample,
    id: `${exercise._id}-picture-to-sentence-example`,
    order: 0,
  };
}

function isDisplayableImageUrl(value: string): boolean {
  return DISPLAYABLE_IMAGE_URL_PATTERN.test(value.trim());
}

function normalizeForSentenceMatch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(SENTENCE_MATCH_NORMALIZER_PATTERN, "");
}

export function PictureToSentenceRenderer({
  exercise,
  onAnswered,
  questionNumberStart,
}: ExerciseRendererProps) {
  const questions = useMemo(
    () => resolveQuestionsFromPayload(exercise),
    [exercise],
  );
  const exampleQuestion = useMemo(
    () => resolveExampleFromPayload(exercise),
    [exercise],
  );

  const { visibility, setVisibility } = useExerciseTypeVisibility(
    "picture-to-sentence",
    {
      showQuestion: true,
      showPinyin: false,
      showEnglish: false,
      showAnswers: false,
    },
  );

  const [answersByQuestionId, setAnswersByQuestionId] = useState<
    Record<string, string>
  >({});
  const [submitted, setSubmitted] = useState(false);

  const questionSignature = useMemo(
    () => questions.map((question) => question.id).join("|"),
    [questions],
  );

  useEffect(() => {
    setAnswersByQuestionId({});
    setSubmitted(false);
  }, [exercise._id, questionSignature]);

  const evaluation = useMemo(() => {
    const details = questions.map((question) => {
      const input = answersByQuestionId[question.id] ?? "";
      const answered = input.trim().length > 0;
      const isCorrect =
        answered &&
        normalizeForSentenceMatch(input) ===
          normalizeForSentenceMatch(question.sentenceZh);

      return {
        question,
        input,
        answered,
        isCorrect,
      };
    });

    const answeredCount = details.filter((detail) => detail.answered).length;
    const correctCount = details.filter((detail) => detail.isCorrect).length;
    const total = details.length;
    const allFilled = total > 0 && answeredCount === total;
    const isFullyCorrect = allFilled && correctCount === total;

    return {
      details,
      answeredCount,
      correctCount,
      total,
      allFilled,
      isFullyCorrect,
    };
  }, [answersByQuestionId, questions]);

  const submitState: "neutral" | "correct" | "wrong" = !submitted
    ? "neutral"
    : evaluation.isFullyCorrect
      ? "correct"
      : "wrong";

  const questionBase = questionNumberStart ?? 1;

  return (
    <section className="exercise-mode-shell space-y-3">
      <PracticeHeader
        title={resolveTitle(exercise)}
        subtitle="See the picture, use the hint word, then write the full Chinese sentence."
        toggles={[
          {
            id: "picture-to-sentence-show-pinyin",
            label: "Show Pinyin",
            checked: visibility.showPinyin,
            onChange: (nextChecked) => {
              setVisibility({ showPinyin: nextChecked });
            },
          },
          {
            id: "picture-to-sentence-show-english",
            label: "Show English",
            checked: visibility.showEnglish,
            onChange: (nextChecked) => {
              setVisibility({ showEnglish: nextChecked });
            },
          },
          {
            id: "picture-to-sentence-show-answers",
            label: "Show Answers",
            checked: visibility.showAnswers,
            onChange: (nextChecked) => {
              setVisibility({ showAnswers: nextChecked });
            },
          },
        ]}
      />

      {exampleQuestion ? (
        <article className="rounded-md border border-stone-200 bg-white/95 p-3 shadow-sm dark:border-border dark:bg-card/95">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-600 dark:text-muted-foreground">
            Example
          </p>

          <div className="mt-2 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
            <div className="overflow-hidden rounded-md border border-stone-200 bg-stone-50 dark:border-border dark:bg-muted/35">
              {isDisplayableImageUrl(exampleQuestion.picture) ? (
                <img
                  src={exampleQuestion.picture}
                  alt="Picture to sentence example"
                  className="h-56 w-full object-contain bg-stone-100 dark:bg-muted/50"
                  loading="lazy"
                />
              ) : (
                <div className="grid h-56 place-items-center px-3 text-center text-xs text-stone-600 dark:text-muted-foreground">
                  <span>
                    {exampleQuestion.picture ||
                      "Image reference is not configured for this question."}
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-3">
              <div className="rounded-md border border-stone-200 bg-stone-50/85 p-2 dark:border-border dark:bg-muted/25">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-600 dark:text-muted-foreground">
                  Word Hint
                </p>
                <LocalizedTextStack
                  primary={exampleQuestion.word.zh}
                  secondaryLines={resolveSecondaryLines({
                    showPinyin: visibility.showPinyin,
                    showEnglish: visibility.showEnglish,
                    pinyin: exampleQuestion.word.pinyin,
                    english: exampleQuestion.word.en,
                  })}
                  containerClassName="mt-1"
                  primaryClassName="text-[2.2rem] font-semibold leading-tight text-stone-900"
                  secondaryClassName="text-sm text-stone-700 dark:text-muted-foreground"
                />
              </div>

              <div className="rounded-md border border-stone-200 bg-stone-50/85 p-2 dark:border-border dark:bg-muted/25">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-600 dark:text-muted-foreground">
                  Expected Sentence
                </p>
                <LocalizedTextStack
                  primary={exampleQuestion.sentenceZh}
                  secondaryLines={resolveSecondaryLines({
                    showPinyin: visibility.showPinyin,
                    showEnglish: visibility.showEnglish,
                    pinyin: exampleQuestion.sentencePinyin,
                    english: exampleQuestion.sentenceEn,
                  })}
                  containerClassName="mt-1"
                  primaryClassName="text-[1.8rem] font-medium leading-tight text-stone-900"
                  secondaryClassName="text-xs text-stone-700 dark:text-muted-foreground"
                />
              </div>
            </div>
          </div>
        </article>
      ) : null}

      {evaluation.total === 0 ? (
        <article className="rounded-md border border-dashed border-stone-300 bg-white/80 p-4 text-sm text-stone-600 dark:border-border dark:bg-card/80 dark:text-muted-foreground">
          This exercise has no valid picture-to-sentence questions yet.
        </article>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200 bg-white/90 px-3 py-2 text-xs text-stone-700 shadow-sm dark:border-border dark:bg-card/90 dark:text-muted-foreground">
            <p>
              Answered {evaluation.answeredCount}/{evaluation.total} | Correct{" "}
              {evaluation.correctCount}/{evaluation.total}
            </p>
            <p className="text-[10px] text-stone-500 dark:text-muted-foreground">
              Matching ignores spaces and punctuation.
            </p>
          </div>

          <div className="grid gap-3">
            {evaluation.details.map((detail, index) => {
              const theme = getPracticePairTheme(index);
              const showAnswer = visibility.showAnswers || submitted;
              const questionNumber = questionBase + index;

              const rowState: "neutral" | "correct" | "wrong" = !submitted
                ? "neutral"
                : detail.isCorrect
                  ? "correct"
                  : "wrong";

              const statusText = !submitted
                ? ""
                : detail.isCorrect
                  ? "Correct"
                  : detail.answered
                    ? "Try again"
                    : "No answer";

              return (
                <article
                  key={detail.question.id}
                  className={combineClasses(
                    "relative overflow-hidden rounded-md border p-3 shadow-sm",
                    theme.row,
                    submitted
                      ? detail.isCorrect
                        ? "ring-1 ring-emerald-400/70"
                        : "ring-1 ring-rose-400/70"
                      : "",
                  )}
                >
                  <PracticeResultWatermark
                    visible={submitted}
                    state={rowState}
                  />

                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 pr-12">
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-700 dark:text-muted-foreground">
                      Question {questionNumber}
                    </p>
                    {submitted ? (
                      <span
                        className={combineClasses(
                          "rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                          detail.isCorrect
                            ? "border-emerald-400/75 bg-emerald-100/90 text-emerald-700 dark:border-emerald-500/65 dark:bg-emerald-500/20 dark:text-emerald-100"
                            : "border-rose-400/75 bg-rose-100/90 text-rose-700 dark:border-rose-500/65 dark:bg-rose-500/20 dark:text-rose-100",
                        )}
                      >
                        {statusText}
                      </span>
                    ) : null}
                  </div>

                  <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
                    <figure className="overflow-hidden rounded-md border border-stone-200 bg-stone-50 dark:border-border dark:bg-muted/35">
                      {isDisplayableImageUrl(detail.question.picture) ? (
                        <img
                          src={detail.question.picture}
                          alt={`Picture for question ${questionNumber}`}
                          className="h-64 w-full object-contain bg-stone-100 dark:bg-muted/50"
                          loading="lazy"
                        />
                      ) : (
                        <div className="grid h-64 place-items-center px-3 text-center text-xs text-stone-600 dark:text-muted-foreground">
                          <span>
                            {detail.question.picture ||
                              "Image reference is not configured for this question."}
                          </span>
                        </div>
                      )}
                    </figure>

                    <div className="grid gap-3">
                      <div className="rounded-md border border-stone-200 bg-stone-50/90 p-2 dark:border-border dark:bg-muted/25">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-600 dark:text-muted-foreground">
                          Word Hint
                        </p>
                        <LocalizedTextStack
                          primary={detail.question.word.zh}
                          secondaryLines={resolveSecondaryLines({
                            showPinyin: visibility.showPinyin,
                            showEnglish: visibility.showEnglish,
                            pinyin: detail.question.word.pinyin,
                            english: detail.question.word.en,
                          })}
                          containerClassName="mt-1"
                          primaryClassName="text-[2.3rem] font-semibold leading-tight text-stone-900"
                          secondaryClassName="text-sm text-stone-700 dark:text-muted-foreground"
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <label
                          htmlFor={`${detail.question.id}-answer`}
                          className="text-[11px] font-semibold uppercase tracking-wide text-stone-700 dark:text-muted-foreground"
                        >
                          Write the sentence in Chinese
                        </label>
                        <textarea
                          id={`${detail.question.id}-answer`}
                          value={detail.input}
                          onChange={(event) => {
                            setSubmitted(false);
                            setAnswersByQuestionId((previous) => ({
                              ...previous,
                              [detail.question.id]: event.target.value,
                            }));
                          }}
                          rows={2}
                          placeholder="Type your sentence here"
                          className="hanzi-text w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-[1.15rem] leading-relaxed text-stone-900 shadow-sm outline-none transition focus:border-primary/65 focus:ring-2 focus:ring-primary/25 dark:border-border dark:bg-background dark:text-foreground"
                          style={{ fontSize: "var(--exercise-hanzi-size, 26px)" }}
                        />
                      </div>

                      {showAnswer ? (
                        <div className="rounded-md border border-stone-200 bg-stone-50/90 p-2 dark:border-border dark:bg-muted/25">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-600 dark:text-muted-foreground">
                            Expected Sentence
                          </p>
                          <LocalizedTextStack
                            primary={detail.question.sentenceZh}
                            secondaryLines={resolveSecondaryLines({
                              showPinyin: visibility.showPinyin,
                              showEnglish: visibility.showEnglish,
                              pinyin: detail.question.sentencePinyin,
                              english: detail.question.sentenceEn,
                            })}
                            containerClassName="mt-1"
                            primaryClassName="text-[1.75rem] font-medium leading-tight text-stone-900"
                            secondaryClassName="text-xs text-stone-700 dark:text-muted-foreground"
                          />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSubmitted(true);
                onAnswered(exercise._id, evaluation.isFullyCorrect);
              }}
              className="inline-flex rounded-md border border-primary/45 bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
            >
              Check Answers
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setAnswersByQuestionId({});
              }}
              className="inline-flex rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-semibold text-stone-700 transition hover:border-primary/35 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 dark:border-border dark:bg-card dark:text-foreground"
            >
              Reset
            </button>
          </div>

          {submitted ? (
            <div className="relative rounded-md border border-stone-200 bg-white/95 p-3 shadow-sm dark:border-border dark:bg-card/95">
              <p className="pr-16 text-sm font-semibold text-stone-900 dark:text-foreground">
                Score: {evaluation.correctCount}/{evaluation.total}
              </p>
              <p className="mt-0.5 pr-16 text-xs text-stone-600 dark:text-muted-foreground">
                {evaluation.isFullyCorrect
                  ? "Excellent. Every sentence matches the expected answer."
                  : "Some sentences still need adjustment. Review and try again."}
              </p>
              <PracticeResultWatermark visible state={submitState} />
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
