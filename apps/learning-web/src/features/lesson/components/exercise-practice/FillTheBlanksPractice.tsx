import { useEffect, useMemo, type ReactNode } from "react";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  PRACTICE_EXAMPLE_THEME,
  getPracticePairTheme,
  InlineQuestionLabel,
  LocalizedTextStack,
  PracticeResultWatermark,
  PracticeHeader,
  combineClasses,
  resolveSecondaryLines,
} from "./shared";

export type FillTheBlanksOption = {
  id: string;
  textZh?: string;
  textPinyin?: string;
  textEnglish?: string;
};

export type FillTheBlanksQuestion = {
  id: string;
  order: number;
  sentenceZh?: string;
  sentencePinyin?: string;
  sentenceEnglish?: string;
  correctOptionId?: string;
};

export type FillTheBlanksVisibility = {
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type FillTheBlanksSubmitResult = {
  isCorrect: boolean;
  answeredCount: number;
  correctCount: number;
  total: number;
  selectionsByQuestion: Record<string, string>;
};

type FillTheBlanksPracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  questionNumberStart?: number;
  options: FillTheBlanksOption[];
  questions: FillTheBlanksQuestion[];
  exampleQuestion?: FillTheBlanksQuestion;
  exampleAnswerOptionId?: string;
  visibility: FillTheBlanksVisibility;
  onVisibilityChange: (patch: Partial<FillTheBlanksVisibility>) => void;
  onSubmitResult?: (result: FillTheBlanksSubmitResult) => void;
};

const EMPTY_SELECTIONS: Record<string, string> = {};

function resolveOptionLabel(option: FillTheBlanksOption): string {
  return (
    option.textZh?.trim() ||
    option.textEnglish?.trim() ||
    toLowercasePinyin(option.textPinyin) ||
    option.id
  );
}

function resolveOptionSupplementaryLines(
  option: FillTheBlanksOption,
  visibility: FillTheBlanksVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: option.textPinyin,
    english: option.textEnglish,
  });
}

function resolveQuestionSupplementaryLines(
  question: Pick<FillTheBlanksQuestion, "sentencePinyin" | "sentenceEnglish">,
  visibility: FillTheBlanksVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.sentencePinyin,
    english: question.sentenceEnglish,
  });
}

function fillSentenceWithAnswer(sentence: string, answerLabel: string): string {
  const trimmed = sentence.trim();
  if (!trimmed) {
    return `____ ${answerLabel}`;
  }

  const withReplacedBlank = trimmed
    .replace(/_{2,}/g, answerLabel)
    .replace(/（\s*）/g, `（${answerLabel}）`)
    .replace(/\(\s*\)/g, `(${answerLabel})`)
    .replace(/\[\s*\]/g, `[${answerLabel}]`)
    .replace(/【\s*】/g, `【${answerLabel}】`)
    .replace(/□+/g, answerLabel);

  if (withReplacedBlank !== trimmed) {
    return withReplacedBlank;
  }

  return `${trimmed} [${answerLabel}]`;
}

function renderSentenceWithBlank(sentence: string): ReactNode {
  const trimmed = sentence.trim() || "-";
  const blankPattern = /_{2,}|（\s*）|\(\s*\)|\[\s*\]|【\s*】|□+/g;
  const parts = trimmed.split(blankPattern);

  if (parts.length === 1) {
    return (
      <>
        {trimmed}{" "}
        <span className="inline-flex min-w-20 items-center justify-center border-b-2 border-primary px-2 text-primary">
          ______
        </span>
      </>
    );
  }

  return parts.map((part, index) => (
    <span key={`sentence-part:${index}`}>
      {part}
      {index < parts.length - 1 ? (
        <span className="mx-1 inline-flex min-w-20 items-center justify-center border-b-2 border-primary px-2 text-primary">
          ______
        </span>
      ) : null}
    </span>
  ));
}

export function FillTheBlanksPractice({
  exerciseId,
  title,
  subtitle,
  questionNumberStart = 1,
  options,
  questions,
  exampleQuestion,
  exampleAnswerOptionId,
  visibility,
  onVisibilityChange,
  onSubmitResult,
}: FillTheBlanksPracticeProps) {
  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );
  const optionMap = useMemo(() => {
    const mapped = new Map<string, FillTheBlanksOption>();
    for (const option of options) {
      mapped.set(option.id, option);
    }
    return mapped;
  }, [options]);
  const optionIndexById = useMemo(() => {
    const mapped = new Map<string, number>();
    options.forEach((option, index) => {
      mapped.set(option.id, index);
    });
    return mapped;
  }, [options]);

  const session = useExerciseSessionStore(
    (state) => state.fillTheBlanksByExercise[exerciseId],
  );
  const initSession = useExerciseSessionStore(
    (state) => state.initFillTheBlanksSession,
  );
  const selectOption = useExerciseSessionStore(
    (state) => state.selectFillTheBlanksOption,
  );
  const setSubmitted = useExerciseSessionStore(
    (state) => state.setFillTheBlanksSubmitted,
  );
  const resetSession = useExerciseSessionStore(
    (state) => state.resetFillTheBlanksSession,
  );

  useEffect(() => {
    initSession(exerciseId);
    resetSession(exerciseId);
  }, [exerciseId, initSession, resetSession]);

  const selectionsByQuestion =
    session?.selectionsByQuestion ?? EMPTY_SELECTIONS;
  const submitted = session?.submitted ?? false;
  const resolvedQuestionNumberStart = Number.isFinite(questionNumberStart)
    ? Math.max(1, Math.trunc(questionNumberStart))
    : 1;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    const selected = selectionsByQuestion[question.id];
    return selected ? sum + 1 : sum;
  }, 0);

  const showAnswer = visibility.showAnswers || submitted;

  const activeExampleQuestion = exampleQuestion;
  const exampleResolvedAnswerId =
    exampleAnswerOptionId ?? activeExampleQuestion?.correctOptionId ?? "-";
  const exampleOption = exampleResolvedAnswerId
    ? optionMap.get(exampleResolvedAnswerId)
    : undefined;
  const exampleAnswerLabel = exampleOption
    ? resolveOptionLabel(exampleOption)
    : exampleResolvedAnswerId;
  const exampleFilledSentence = activeExampleQuestion?.sentenceZh
    ? fillSentenceWithAnswer(
        activeExampleQuestion.sentenceZh,
        exampleAnswerLabel,
      )
    : undefined;
  const exampleSupplementaryLines = activeExampleQuestion
    ? resolveQuestionSupplementaryLines(activeExampleQuestion, visibility)
    : [];

  const evaluate = (): FillTheBlanksSubmitResult => {
    const total = sortedQuestions.length;
    const correctCount = sortedQuestions.reduce((sum, question) => {
      const correctOptionId = question.correctOptionId;
      const selected = selectionsByQuestion[question.id];
      if (!correctOptionId) {
        return sum;
      }

      return selected === correctOptionId ? sum + 1 : sum;
    }, 0);

    return {
      isCorrect: total > 0 && correctCount === total,
      answeredCount,
      correctCount,
      total,
      selectionsByQuestion,
    };
  };

  return (
    <section className="exercise-mode-shell grid gap-1.5 rounded-md border border-stone-300 bg-white/95 dark:border-border dark:bg-card/95 p-2.5 shadow-sm sm:p-3 lg:gap-1.5 lg:p-2.5">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        toggles={[
          {
            id: "show-pinyin",
            label: "Pinyin",
            checked: visibility.showPinyin,
            onChange: (showPinyin) => onVisibilityChange({ showPinyin }),
          },
          {
            id: "show-english",
            label: "English",
            checked: visibility.showEnglish,
            onChange: (showEnglish) => onVisibilityChange({ showEnglish }),
          },
          {
            id: "show-answers",
            label: "Answers",
            checked: visibility.showAnswers,
            onChange: (showAnswers) => onVisibilityChange({ showAnswers }),
          },
        ]}
      />

      {options.length > 0 ? (
        <section className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/60 dark:border-border dark:bg-muted/30 p-3 lg:gap-3 lg:p-4">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-xs font-bold uppercase tracking-[0.08em] text-stone-500">
              Option Bank
            </strong>
            <span className="text-xs font-semibold text-stone-600">
              Choose a letter for each blank
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {options.map((option) => {
              const optionIndex = optionIndexById.get(option.id) ?? 0;
              const theme = getPracticePairTheme(optionIndex);

              return (
                <article
                  key={`bank-${option.id}`}
                  className={combineClasses(
                    "relative grid gap-1 rounded-md border p-3 pr-16 lg:p-3 lg:pr-14",
                    theme.option,
                  )}
                >
                  <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
                    <span className="text-2xl font-medium tracking-tight text-stone-400">
                      {option.id}
                    </span>
                  </div>

                  <LocalizedTextStack
                    primary={resolveOptionLabel(option)}
                    secondaryLines={resolveOptionSupplementaryLines(
                      option,
                      visibility,
                    )}
                    primaryClassName="text-xl font-medium leading-relaxed text-stone-900"
                    secondaryClassName="text-sm leading-relaxed text-stone-700"
                  />
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {activeExampleQuestion ? (
        <section
          className={combineClasses(
            "relative grid gap-0.5 rounded-md border p-2 pt-5 lg:gap-0 lg:p-1.5",
            PRACTICE_EXAMPLE_THEME.row,
          )}
        >
          <div className="pointer-events-none absolute right-2 top-1.5 flex flex-col items-end gap-0">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
              EX
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
              {exampleResolvedAnswerId}
            </span>
          </div>

          <span
            className={combineClasses(
              "inline-flex w-fit rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
              PRACTICE_EXAMPLE_THEME.badge,
            )}
          >
            Example
          </span>

          <LocalizedTextStack
            primary={exampleFilledSentence ?? "-"}
            secondaryLines={exampleSupplementaryLines}
            primaryClassName="text-2xl font-medium leading-tight text-stone-900"
            secondaryClassName="text-xs leading-snug text-stone-700"
          />
        </section>
      ) : null}

      {sortedQuestions.length === 0 ? (
        <p className="rounded-md border border-dashed border-stone-300 bg-stone-50 dark:border-border dark:bg-muted/35 px-3 py-2 text-sm text-stone-700">
          No questions configured.
        </p>
      ) : null}

      {sortedQuestions.length > 0 ? (
        <strong className="text-xs uppercase tracking-wider text-stone-500">
          Questions
        </strong>
      ) : null}

      {sortedQuestions.map((question, questionIndex) => {
        const displayQuestionNumber =
          resolvedQuestionNumberStart + questionIndex;
        const selected = selectionsByQuestion[question.id] ?? "";
        const questionSupplementaryLines = resolveQuestionSupplementaryLines(
          question,
          visibility,
        );
        const selectedOptionLabel = selected
          ? optionMap.get(selected)
            ? resolveOptionLabel(optionMap.get(selected) as FillTheBlanksOption)
            : selected
          : "Not selected";
        const correctOptionLabel = question.correctOptionId
          ? optionMap.get(question.correctOptionId)
            ? resolveOptionLabel(
                optionMap.get(question.correctOptionId) as FillTheBlanksOption,
              )
            : question.correctOptionId
          : "Not configured";
        const isCorrect =
          showAnswer &&
          Boolean(question.correctOptionId) &&
          selected === question.correctOptionId;
        const isWrong =
          showAnswer &&
          Boolean(question.correctOptionId) &&
          Boolean(selected) &&
          selected !== question.correctOptionId;

        return (
          <article
            key={question.id}
            className={combineClasses(
              "relative grid gap-1 rounded-md border p-2 lg:gap-0.5 lg:p-1.5",
              "border-stone-200 bg-stone-50/60 dark:border-border dark:bg-muted/30",
              isCorrect ? "ring-2 ring-primary/35" : "",
              isWrong ? "ring-2 ring-destructive/35" : "",
            )}
          >
            <PracticeResultWatermark
              visible={showAnswer}
              state={isCorrect ? "correct" : isWrong ? "wrong" : "neutral"}
            />

            <InlineQuestionLabel
              questionNumber={displayQuestionNumber}
              status={
                showAnswer
                  ? isCorrect
                    ? "correct"
                    : isWrong
                      ? "wrong"
                      : selected
                        ? "answered"
                        : "unanswered"
                  : selected
                    ? "answered"
                    : "unanswered"
              }
            >
              <LocalizedTextStack className="space-y-1">
                <LocalizedTextStack.Chinese
                  as="p"
                  className="text-2xl font-medium leading-relaxed text-stone-900"
                >
                  {renderSentenceWithBlank(question.sentenceZh ?? "-")}
                </LocalizedTextStack.Chinese>
                <LocalizedTextStack.Pinyin>
                  {questionSupplementaryLines[0]}
                </LocalizedTextStack.Pinyin>
                <LocalizedTextStack.English>
                  {questionSupplementaryLines[1]}
                </LocalizedTextStack.English>
              </LocalizedTextStack>
            </InlineQuestionLabel>

            <div className="flex flex-wrap items-center gap-2">
              <p
                className={combineClasses(
                  "text-[11px] font-semibold",
                  selected ? "text-stone-700" : "text-stone-500",
                )}
              >
                {selected ? `Paired: ${selected}` : "Unpaired"}
              </p>
              <button
                type="button"
                className="inline-flex h-6 items-center justify-center rounded-md border border-stone-300 bg-white px-2 text-[10px] font-semibold text-stone-700 transition hover:border-primary/40 hover:bg-primary/10 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/16 dark:hover:text-primary-foreground"
                disabled={!selected}
                onClick={() => {
                  if (submitted) {
                    setSubmitted(exerciseId, false);
                  }

                  selectOption(exerciseId, question.id, "");
                }}
              >
                Reset
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {options.map((option) => {
                const isSelected = selected === option.id;
                const optionTheme = getPracticePairTheme(
                  optionIndexById.get(option.id) ?? 0,
                );

                return (
                  <button
                    key={`${question.id}:${option.id}`}
                    type="button"
                    className={combineClasses(
                    "inline-flex min-h-9 min-w-7 items-center justify-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-bold transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                      isSelected
                        ? combineClasses(
                            optionTheme.badge,
                            "ring-2 ring-white/70",
                          )
                        : "border-stone-200 bg-white text-stone-700 hover:border-primary/40 hover:bg-primary/10 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/16",
                    )}
                    onClick={() => {
                      if (submitted) {
                        setSubmitted(exerciseId, false);
                      }

                      selectOption(exerciseId, question.id, option.id);
                    }}
                  >
                    <span>{option.id}</span>
                    <span className="select-text font-medium">{resolveOptionLabel(option)}</span>
                  </button>
                );
              })}
            </div>

            {showAnswer ? (
              <div className="grid gap-0.5">
                <p className="text-xs font-semibold text-foreground">
                  Answer: {question.correctOptionId ?? "-"}
                </p>
                <p
                  className={combineClasses(
                    "text-xs font-semibold",
                    isCorrect
                      ? "text-primary"
                      : isWrong
                        ? "text-destructive"
                        : "text-primary",
                  )}
                >
                  Your pair: {selected || "Not selected"}
                </p>
                <p className="text-[11px] leading-snug text-stone-600">
                  Answer text: {correctOptionLabel}
                </p>
                {isWrong ? (
                  <p className="text-[11px] leading-snug text-destructive">
                    Your selected text: {selectedOptionLabel}
                  </p>
                ) : null}
              </div>
            ) : null}
          </article>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-stone-600">
          {answeredCount}/{sortedQuestions.length} answered
        </span>
        <button
          type="button"
          className="inline-flex h-9 items-center justify-center rounded-md border border-primary/35 bg-primary/15 px-3 text-xs font-semibold text-primary transition hover:bg-primary/22 dark:border-primary/45 dark:bg-primary/25 dark:text-primary-foreground dark:hover:bg-primary/35"
          onClick={() => {
            const result = evaluate();
            setSubmitted(exerciseId, true);
            onSubmitResult?.(result);
          }}
        >
          Submit
        </button>
      </div>
    </section>
  );
}
