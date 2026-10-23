import { useEffect, useMemo } from "react";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  PRACTICE_EXAMPLE_THEME,
  getPracticePairTheme,
  InlineQuestionLabel,
  LocalizedTextStack,
  PracticeResultWatermark,
  PracticeChoiceOptionCard,
  PracticeHeader,
  combineClasses,
  resolveSecondaryLines,
} from "./shared";

export type ChooseRightAnswersOption = {
  id: string;
  textZh?: string;
  textPinyin?: string;
  textEnglish?: string;
};

export type ChooseRightAnswersQuestion = {
  id: string;
  order: number;
  passageGroupId?: string;
  passageZh?: string;
  passagePinyin?: string;
  passageEnglish?: string;
  promptZh?: string;
  promptPinyin?: string;
  promptEnglish?: string;
  options: ChooseRightAnswersOption[];
  correctOptionId?: string;
};

type ChooseRightAnswersQuestionGroup = {
  id: string;
  passageZh?: string;
  passagePinyin?: string;
  passageEnglish?: string;
  questions: ChooseRightAnswersQuestion[];
};

export type ChooseRightAnswersVisibility = {
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type ChooseRightAnswersSubmitResult = {
  isCorrect: boolean;
  answeredCount: number;
  correctCount: number;
  total: number;
  scorePercent: number;
  selectionsByQuestion: Record<string, string>;
  wrongQuestions: Array<{
    questionOrder: number;
    promptLabel: string;
    selectedOptionLabel: string;
    correctOptionLabel: string;
  }>;
};

type ChooseRightAnswersPracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  questionNumberStart?: number;
  questions: ChooseRightAnswersQuestion[];
  exampleQuestion?: ChooseRightAnswersQuestion;
  exampleAnswerOptionId?: string;
  visibility: ChooseRightAnswersVisibility;
  onVisibilityChange: (patch: Partial<ChooseRightAnswersVisibility>) => void;
  onSubmitResult?: (result: ChooseRightAnswersSubmitResult) => void;
};

const EMPTY_SELECTIONS: Record<string, string> = {};

function resolveOptionPrimary(option: ChooseRightAnswersOption): string {
  return (
    option.textZh?.trim() ||
    option.textEnglish?.trim() ||
    toLowercasePinyin(option.textPinyin) ||
    option.id
  );
}

function resolvePromptPrimary(question: ChooseRightAnswersQuestion): string {
  return (
    question.promptZh?.trim() ||
    question.promptEnglish?.trim() ||
    toLowercasePinyin(question.promptPinyin) ||
    "-"
  );
}

function resolvePassagePrimary(question: ChooseRightAnswersQuestion): string {
  return (
    question.passageZh?.trim() ||
    question.passageEnglish?.trim() ||
    toLowercasePinyin(question.passagePinyin) ||
    ""
  );
}

function resolvePassagePrimaryFromGroup(
  group: Pick<
    ChooseRightAnswersQuestionGroup,
    "passageZh" | "passagePinyin" | "passageEnglish"
  >,
): string {
  return (
    group.passageZh?.trim() ||
    group.passageEnglish?.trim() ||
    toLowercasePinyin(group.passagePinyin) ||
    ""
  );
}

function resolveOptionSecondaryLines(
  option: ChooseRightAnswersOption,
  visibility: ChooseRightAnswersVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: option.textPinyin,
    english: option.textEnglish,
  });
}

function resolvePromptSecondaryLines(
  question: Pick<ChooseRightAnswersQuestion, "promptPinyin" | "promptEnglish">,
  visibility: ChooseRightAnswersVisibility,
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
    ChooseRightAnswersQuestion,
    "passagePinyin" | "passageEnglish"
  >,
  visibility: ChooseRightAnswersVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.passagePinyin,
    english: question.passageEnglish,
  });
}

function resolvePassageSecondaryLinesFromGroup(
  group: Pick<
    ChooseRightAnswersQuestionGroup,
    "passagePinyin" | "passageEnglish"
  >,
  visibility: ChooseRightAnswersVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: group.passagePinyin,
    english: group.passageEnglish,
  });
}

function buildQuestionGroups(
  sortedQuestions: ChooseRightAnswersQuestion[],
): ChooseRightAnswersQuestionGroup[] {
  const groups = new Map<string, ChooseRightAnswersQuestionGroup>();

  for (const question of sortedQuestions) {
    const groupId = question.passageGroupId?.trim() || question.id;
    const existing = groups.get(groupId);

    if (!existing) {
      groups.set(groupId, {
        id: groupId,
        passageZh: question.passageZh,
        passagePinyin: question.passagePinyin,
        passageEnglish: question.passageEnglish,
        questions: [question],
      });
      continue;
    }

    if (!existing.passageZh && question.passageZh) {
      existing.passageZh = question.passageZh;
    }

    if (!existing.passagePinyin && question.passagePinyin) {
      existing.passagePinyin = question.passagePinyin;
    }

    if (!existing.passageEnglish && question.passageEnglish) {
      existing.passageEnglish = question.passageEnglish;
    }

    existing.questions.push(question);
  }

  return Array.from(groups.values());
}

function buildOptionLabelById(
  options: ChooseRightAnswersOption[],
): Map<string, string> {
  const mapped = new Map<string, string>();
  for (const option of options) {
    mapped.set(option.id, `${option.id}. ${resolveOptionPrimary(option)}`);
  }
  return mapped;
}

function evaluateSelections(args: {
  sortedQuestions: ChooseRightAnswersQuestion[];
  selectionsByQuestion: Record<string, string>;
  questionNumberStart: number;
}): ChooseRightAnswersSubmitResult {
  const { sortedQuestions, selectionsByQuestion, questionNumberStart } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return selectionsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  let correctCount = 0;
  const wrongQuestions: ChooseRightAnswersSubmitResult["wrongQuestions"] = [];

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
      promptLabel: resolvePromptPrimary(question),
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

export function ChooseRightAnswersPractice({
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
}: ChooseRightAnswersPracticeProps) {
  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );

  const session = useExerciseSessionStore(
    (state) => state.chooseRightAnswersByExercise[exerciseId],
  );
  const initSession = useExerciseSessionStore(
    (state) => state.initChooseRightAnswersSession,
  );
  const selectOption = useExerciseSessionStore(
    (state) => state.selectChooseRightAnswersOption,
  );
  const setSubmitted = useExerciseSessionStore(
    (state) => state.setChooseRightAnswersSubmitted,
  );
  const resetSession = useExerciseSessionStore(
    (state) => state.resetChooseRightAnswersSession,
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

  const displayNumberByQuestionId = useMemo(() => {
    const mapped = new Map<string, number>();
    sortedQuestions.forEach((question, index) => {
      mapped.set(question.id, resolvedQuestionNumberStart + index);
    });
    return mapped;
  }, [resolvedQuestionNumberStart, sortedQuestions]);

  const questionGroups = useMemo(
    () => buildQuestionGroups(sortedQuestions),
    [sortedQuestions],
  );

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
    <section className="exercise-mode-shell grid gap-1.5 rounded-md border border-stone-300 bg-white/95 dark:border-border dark:bg-card/95 p-2 shadow-sm sm:p-2.5 lg:gap-1 lg:p-2">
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

      {exampleQuestion ? (
        <section
          className={combineClasses(
            "relative grid gap-0.5 rounded-md border p-1.5 pt-5 lg:gap-0.5 lg:p-1.5",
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
              "inline-flex w-fit rounded-md border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider",
              PRACTICE_EXAMPLE_THEME.badge,
            )}
          >
            Example
          </span>

          <LocalizedTextStack
            primary={resolvePassagePrimary(exampleQuestion) || "-"}
            secondaryLines={resolvePassageSecondaryLines(
              exampleQuestion,
              visibility,
            )}
            primaryClassName="text-base font-medium leading-tight text-stone-900"
            secondaryClassName="text-[10px] leading-tight text-stone-700"
          />

          <LocalizedTextStack
            primary={`★ ${resolvePromptPrimary(exampleQuestion)}`}
            secondaryLines={resolvePromptSecondaryLines(
              exampleQuestion,
              visibility,
            )}
            primaryClassName="text-xl font-medium leading-tight text-stone-900"
            secondaryClassName="text-[10px] leading-tight text-stone-700"
          />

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

          <p className="text-[11px] font-semibold text-primary">
            Correct example answer: {exampleResolvedAnswerLabel}
          </p>
        </section>
      ) : null}

      {sortedQuestions.length === 0 ? (
        <p className="rounded-md border border-dashed border-stone-300 bg-stone-50 dark:border-border dark:bg-muted/35 px-3 py-2 text-sm text-stone-700">
          No questions configured.
        </p>
      ) : null}

      {questionGroups.map((group) => {
        return (
          <article
            key={`passage-${group.id}`}
            className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/60 p-3 dark:border-border dark:bg-muted/30 lg:gap-3 lg:p-4"
          >
            <div className="grid max-w-3xl gap-1.5">
              <span className="text-xs font-bold uppercase tracking-[0.08em] text-stone-500">
                Passage
              </span>
              <LocalizedTextStack
                primary={resolvePassagePrimaryFromGroup(group) || "-"}
                secondaryLines={resolvePassageSecondaryLinesFromGroup(
                  group,
                  visibility,
                )}
                primaryClassName="text-xl font-medium leading-relaxed text-stone-900"
                secondaryClassName="text-sm leading-relaxed text-stone-700"
              />
            </div>

            <div className="grid gap-2 border-t border-stone-200/80 pt-2 dark:border-border/80 lg:gap-3 lg:pt-3">
              {group.questions.map((question) => {
                const displayQuestionNumber =
                  displayNumberByQuestionId.get(question.id) ??
                  resolvedQuestionNumberStart;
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
                  <section
                    key={question.id}
                    className={combineClasses(
                      "relative grid gap-1 rounded-md border border-stone-200 bg-white/80 p-2 dark:border-border dark:bg-card/70 lg:gap-0.5 lg:p-1.5",
                      isCorrect ? "ring-2 ring-primary/35" : "",
                      isWrong ? "ring-2 ring-destructive/35" : "",
                    )}
                  >
                    <PracticeResultWatermark
                      visible={showAnswer}
                      state={
                        isCorrect ? "correct" : isWrong ? "wrong" : "neutral"
                      }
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
                      <LocalizedTextStack
                        primary={`★ ${resolvePromptPrimary(question)}`}
                        secondaryLines={resolvePromptSecondaryLines(
                          question,
                          visibility,
                        )}
                        primaryClassName="text-2xl font-medium leading-relaxed text-stone-900"
                        secondaryClassName="text-sm leading-relaxed text-stone-700"
                      />
                    </InlineQuestionLabel>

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
                  </section>
                );
              })}
            </div>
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
                  key={`wrong-${wrong.questionOrder}-${wrong.promptLabel}`}
                  className="rounded-md border border-destructive/35 bg-destructive/10 px-2 py-1 dark:border-destructive/45 dark:bg-destructive/18"
                >
                  <p className="text-xs font-semibold text-destructive">
                    Q{wrong.questionOrder}: {wrong.promptLabel}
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
