import { useEffect, useMemo } from "react";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  PRACTICE_EXAMPLE_THEME,
  getPracticePairTheme,
  LocalizedTextStack,
  PracticeResultWatermark,
  PracticeChoiceOptionCard,
  PracticeHeader,
  combineClasses,
  resolveSecondaryLines,
} from "./shared";

export type ListenChooseOptionsOption = {
  id: string;
  textZh?: string;
  textPinyin?: string;
  textEnglish?: string;
};

export type ListenChooseOptionsQuestion = {
  id: string;
  order: number;
  passageZh?: string;
  passagePinyin?: string;
  passageEnglish?: string;
  promptZh?: string;
  promptPinyin?: string;
  promptEnglish?: string;
  options: ListenChooseOptionsOption[];
  correctOptionId?: string;
};

export type ListenChooseOptionsVisibility = {
  showPassage: boolean;
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type ListenChooseOptionsSubmitResult = {
  isCorrect: boolean;
  answeredCount: number;
  correctCount: number;
  total: number;
  scorePercent: number;
  selectionsByQuestion: Record<string, string>;
  wrongQuestions: Array<{
    questionOrder: number;
    questionLabel: string;
    selectedOptionLabel: string;
    correctOptionLabel: string;
  }>;
};

type ListenChooseOptionsPracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  questionNumberStart?: number;
  questions: ListenChooseOptionsQuestion[];
  exampleQuestion?: ListenChooseOptionsQuestion;
  exampleAnswerOptionId?: string;
  visibility: ListenChooseOptionsVisibility;
  onVisibilityChange: (patch: Partial<ListenChooseOptionsVisibility>) => void;
  onSubmitResult?: (result: ListenChooseOptionsSubmitResult) => void;
};

const EMPTY_SELECTIONS: Record<string, string> = {};

function resolveOptionPrimary(option: ListenChooseOptionsOption): string {
  return (
    option.textZh?.trim() ||
    option.textEnglish?.trim() ||
    toLowercasePinyin(option.textPinyin) ||
    option.id
  );
}

function resolveQuestionPrimary(question: ListenChooseOptionsQuestion): string {
  return (
    question.promptZh?.trim() ||
    question.promptEnglish?.trim() ||
    toLowercasePinyin(question.promptPinyin) ||
    "-"
  );
}

function resolvePassagePrimary(question: ListenChooseOptionsQuestion): string {
  return (
    question.passageZh?.trim() ||
    question.passageEnglish?.trim() ||
    toLowercasePinyin(question.passagePinyin) ||
    ""
  );
}

function resolveOptionSecondaryLines(
  option: ListenChooseOptionsOption,
  visibility: ListenChooseOptionsVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: option.textPinyin,
    english: option.textEnglish,
  });
}

function resolveQuestionSecondaryLines(
  question: ListenChooseOptionsQuestion,
  visibility: ListenChooseOptionsVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.promptPinyin,
    english: question.promptEnglish,
  });
}

function resolvePassageSecondaryLines(
  question: Pick<
    ListenChooseOptionsQuestion,
    "passagePinyin" | "passageEnglish"
  >,
  visibility: ListenChooseOptionsVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.passagePinyin,
    english: question.passageEnglish,
  });
}

function buildOptionLabelById(
  options: ListenChooseOptionsOption[],
): Map<string, string> {
  const mapped = new Map<string, string>();
  for (const option of options) {
    mapped.set(option.id, `${option.id}. ${resolveOptionPrimary(option)}`);
  }
  return mapped;
}

function evaluateSelections(args: {
  sortedQuestions: ListenChooseOptionsQuestion[];
  selectionsByQuestion: Record<string, string>;
  questionNumberStart: number;
}): ListenChooseOptionsSubmitResult {
  const { sortedQuestions, selectionsByQuestion, questionNumberStart } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return selectionsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  let correctCount = 0;
  const wrongQuestions: ListenChooseOptionsSubmitResult["wrongQuestions"] = [];

  for (const [questionIndex, question] of sortedQuestions.entries()) {
    const selected = selectionsByQuestion[question.id] ?? "";
    const correct = question.correctOptionId ?? "";
    const optionLabelById = buildOptionLabelById(question.options);

    if (selected && correct && selected === correct) {
      correctCount += 1;
      continue;
    }

    if (!selected && !correct) {
      continue;
    }

    wrongQuestions.push({
      questionOrder: questionNumberStart + questionIndex,
      questionLabel: resolveQuestionPrimary(question),
      selectedOptionLabel: selected
        ? (optionLabelById.get(selected) ?? selected)
        : "Not answered",
      correctOptionLabel: correct
        ? (optionLabelById.get(correct) ?? correct)
        : "Not configured",
    });
  }

  const total = sortedQuestions.length;
  const scorePercent = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  return {
    isCorrect: total > 0 && correctCount === total,
    answeredCount,
    correctCount,
    total,
    scorePercent,
    selectionsByQuestion,
    wrongQuestions,
  };
}

export function ListenChooseOptionsPractice({
  exerciseId,
  title,
  subtitle,
  questionNumberStart = 1,
  questions,
  exampleQuestion,
  exampleAnswerOptionId,
  visibility,
  onVisibilityChange,
  onSubmitResult,
}: ListenChooseOptionsPracticeProps) {
  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );

  const session = useExerciseSessionStore(
    (state) => state.listenChooseOptionsByExercise[exerciseId],
  );
  const initSession = useExerciseSessionStore(
    (state) => state.initListenChooseOptionsSession,
  );
  const selectOption = useExerciseSessionStore(
    (state) => state.selectListenChooseOptionsOption,
  );
  const setSubmitted = useExerciseSessionStore(
    (state) => state.setListenChooseOptionsSubmitted,
  );
  const resetSession = useExerciseSessionStore(
    (state) => state.resetListenChooseOptionsSession,
  );

  useEffect(() => {
    initSession(exerciseId);
    resetSession(exerciseId);
  }, [exerciseId, initSession, resetSession]);

  const selectionsByQuestion =
    session?.selectionsByQuestion ?? EMPTY_SELECTIONS;
  const submitted = session?.submitted ?? false;

  const showAnswer = visibility.showAnswers || submitted;
  const resolvedQuestionNumberStart = Number.isFinite(questionNumberStart)
    ? Math.max(1, Math.trunc(questionNumberStart))
    : 1;

  const evaluation = useMemo(
    () =>
      evaluateSelections({
        sortedQuestions,
        selectionsByQuestion,
        questionNumberStart: resolvedQuestionNumberStart,
      }),
    [resolvedQuestionNumberStart, selectionsByQuestion, sortedQuestions],
  );

  const exampleOptionById = useMemo(
    () =>
      exampleQuestion
        ? buildOptionLabelById(exampleQuestion.options)
        : new Map<string, string>(),
    [exampleQuestion],
  );

  const exampleResolvedAnswerId =
    exampleAnswerOptionId ?? exampleQuestion?.correctOptionId ?? "-";
  const exampleResolvedAnswerLabel =
    exampleOptionById.get(exampleResolvedAnswerId) ?? exampleResolvedAnswerId;
  const hideInlineAnswerDetails =
    submitted && evaluation.wrongQuestions.length > 0;

  return (
    <section className="exercise-mode-shell grid gap-1.5 rounded-md border border-stone-300 bg-white/95 dark:border-border dark:bg-card/95 p-2.5 shadow-sm sm:p-3 lg:gap-1.5 lg:p-2.5">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        toggles={[
          {
            id: "show-passage",
            label: "Passage",
            checked: visibility.showPassage,
            onChange: (showPassage) => onVisibilityChange({ showPassage }),
          },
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

      {exampleQuestion ? (
        <section
          className={combineClasses(
            "relative grid gap-1 rounded-md border p-2 pt-5 lg:gap-0.5 lg:p-1.5",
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

          {resolvePassagePrimary(exampleQuestion) ? (
            visibility.showPassage ? (
              <div className="rounded-md border border-primary/35 bg-primary/10 p-2 dark:border-primary/45 dark:bg-primary/18">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                  Passage
                </p>
                <LocalizedTextStack
                  primary={resolvePassagePrimary(exampleQuestion)}
                  secondaryLines={resolvePassageSecondaryLines(
                    exampleQuestion,
                    visibility,
                  )}
                  primaryClassName="text-lg font-medium leading-tight text-foreground"
                  secondaryClassName="text-xs leading-snug text-muted-foreground"
                />
              </div>
            ) : (
              <p className="text-[11px] font-semibold text-muted-foreground">
                Passage hidden by default. Enable Passage toggle to show text.
              </p>
            )
          ) : null}

          <div className="rounded-md border border-border/70 bg-card/70 p-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Question
            </p>
            <LocalizedTextStack
              primary={`★ ${resolveQuestionPrimary(exampleQuestion)}`}
              secondaryLines={resolveQuestionSecondaryLines(
                exampleQuestion,
                visibility,
              )}
              primaryClassName="text-2xl font-medium leading-tight text-foreground"
              secondaryClassName="text-xs leading-snug text-muted-foreground"
            />
          </div>

          <div className="grid gap-1 sm:grid-cols-3">
            {exampleQuestion.options.map((option, optionIndex) => {
              const theme = getPracticePairTheme(optionIndex);
              const isAnswer = option.id === exampleResolvedAnswerId;

              return (
                <PracticeChoiceOptionCard
                  key={`example:${option.id}`}
                  id={option.id}
                  primary={resolveOptionPrimary(option)}
                  secondaryLines={resolveOptionSecondaryLines(
                    option,
                    visibility,
                  )}
                  themeClass={theme.option}
                  selected={isAnswer}
                />
              );
            })}
          </div>

          <p className="text-[11px] font-semibold text-muted-foreground">
            Correct example answer: {exampleResolvedAnswerLabel}
          </p>
        </section>
      ) : null}

      {sortedQuestions.length === 0 ? (
        <p className="rounded-md border border-dashed border-stone-300 bg-stone-50 dark:border-border dark:bg-muted/35 px-3 py-2 text-sm text-stone-700">
          No questions configured.
        </p>
      ) : null}

      {sortedQuestions.map((question, questionIndex) => {
        const displayQuestionNumber = resolvedQuestionNumberStart + questionIndex;
        const selected = selectionsByQuestion[question.id] ?? "";

        const optionLabelById = buildOptionLabelById(question.options);
        const correctOptionLabel = question.correctOptionId
          ? (optionLabelById.get(question.correctOptionId) ??
            question.correctOptionId)
          : "Not configured";
        const selectedOptionLabel = selected
          ? (optionLabelById.get(selected) ?? selected)
          : "Not selected";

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
              "relative grid gap-1 rounded-md border p-2 pt-5 lg:gap-0.5 lg:p-1.5",
              "border-stone-200 bg-stone-50/60 dark:border-border dark:bg-muted/30",
              isCorrect ? "ring-2 ring-primary/35" : "",
              isWrong ? "ring-2 ring-destructive/35" : "",
            )}
          >
            <div className="pointer-events-none absolute right-2 top-1.5 flex flex-col items-end gap-0">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Q{displayQuestionNumber}
              </span>
              <span
                className={combineClasses(
                  "text-[10px] font-semibold uppercase tracking-wider",
                  selected ? "text-stone-600" : "text-stone-400",
                )}
              >
                {selected || "-"}
              </span>
            </div>

            <PracticeResultWatermark
              visible={showAnswer}
              state={isCorrect ? "correct" : isWrong ? "wrong" : "neutral"}
            />

            {resolvePassagePrimary(question) ? (
              visibility.showPassage ? (
                <div className="rounded-md border border-primary/35 bg-primary/10 p-2 dark:border-primary/45 dark:bg-primary/18">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Passage
                  </p>
                  <LocalizedTextStack
                    primary={resolvePassagePrimary(question)}
                    secondaryLines={resolvePassageSecondaryLines(
                      question,
                      visibility,
                    )}
                    primaryClassName="text-lg font-medium leading-tight text-foreground"
                    secondaryClassName="text-xs leading-snug text-muted-foreground"
                  />
                </div>
              ) : (
                <p className="text-[11px] font-semibold text-muted-foreground">
                  Passage hidden by default.
                </p>
              )
            ) : null}

            <div className="rounded-md border border-border/70 bg-card/70 p-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Question
              </p>
              <LocalizedTextStack
                primary={`★ ${resolveQuestionPrimary(question)}`}
                secondaryLines={resolveQuestionSecondaryLines(
                  question,
                  visibility,
                )}
                primaryClassName="text-2xl font-medium leading-tight text-foreground"
                secondaryClassName="text-xs leading-snug text-muted-foreground"
              />
            </div>

            <div className="grid gap-1 sm:grid-cols-3">
              {question.options.map((option, optionIndex) => {
                const optionTheme = getPracticePairTheme(optionIndex);
                const isSelected = selected === option.id;

                return (
                  <PracticeChoiceOptionCard
                    key={`${question.id}:${option.id}`}
                    id={option.id}
                    primary={resolveOptionPrimary(option)}
                    secondaryLines={resolveOptionSecondaryLines(
                      option,
                      visibility,
                    )}
                    themeClass={optionTheme.option}
                    selected={isSelected}
                    onSelect={() => {
                      if (submitted) {
                        setSubmitted(exerciseId, false);
                      }
                      selectOption(exerciseId, question.id, option.id);
                    }}
                  />
                );
              })}
            </div>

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

            {showAnswer && !hideInlineAnswerDetails ? (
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
                <p className="text-[11px] leading-snug text-stone-700">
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
          {evaluation.answeredCount}/{sortedQuestions.length} answered
        </span>
        <button
          type="button"
          className="inline-flex h-9 items-center justify-center rounded-md border border-primary/35 bg-primary/15 px-3 text-xs font-semibold text-primary transition hover:bg-primary/22 dark:border-primary/45 dark:bg-primary/25 dark:text-primary-foreground dark:hover:bg-primary/35"
          onClick={() => {
            const result = evaluation;
            setSubmitted(exerciseId, true);
            onSubmitResult?.(result);
          }}
        >
          Submit
        </button>
      </div>

      {submitted ? (
        <section className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/80 dark:border-border dark:bg-muted/35 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm font-bold text-stone-900">Result</strong>
            <span className="rounded-md border border-primary/35 bg-primary/15 px-2 py-1 text-xs font-semibold text-primary dark:border-primary/45 dark:bg-primary/25 dark:text-primary-foreground">
              Score: {evaluation.correctCount}/{evaluation.total} (
              {evaluation.scorePercent}%)
            </span>
          </div>

          {evaluation.wrongQuestions.length > 0 ? (
            <div className="grid gap-1">
              <p className="text-xs font-semibold text-destructive">
                Wrong Answers ({evaluation.wrongQuestions.length})
              </p>
              {evaluation.wrongQuestions.map((wrong) => (
                <article
                  key={`wrong-${wrong.questionOrder}-${wrong.questionLabel}`}
                  className="rounded-md border border-destructive/35 bg-destructive/10 px-2 py-1 dark:border-destructive/45 dark:bg-destructive/18"
                >
                  <p className="text-xs font-semibold text-destructive">
                    Q{wrong.questionOrder}: {wrong.questionLabel}
                  </p>
                  <p className="text-[11px] text-destructive">
                    Your answer: {wrong.selectedOptionLabel}
                  </p>
                  <p className="text-[11px] font-semibold text-primary">
                    Correct answer: {wrong.correctOptionLabel}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-md border border-primary/35 bg-primary/10 px-2 py-1 text-xs font-semibold text-primary dark:border-primary/45 dark:bg-primary/18 dark:text-primary-foreground">
              Excellent. All answers are correct.
            </p>
          )}
        </section>
      ) : null}
    </section>
  );
}



