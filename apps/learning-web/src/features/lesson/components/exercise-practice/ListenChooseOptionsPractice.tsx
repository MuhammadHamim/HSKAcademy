import { useEffect, useMemo } from "react";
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
  showQuestion: boolean;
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
    option.textPinyin?.trim() ||
    option.id
  );
}

function resolveQuestionPrimary(question: ListenChooseOptionsQuestion): string {
  return (
    question.promptZh?.trim() ||
    question.promptEnglish?.trim() ||
    question.promptPinyin?.trim() ||
    "-"
  );
}

function resolvePassagePrimary(question: ListenChooseOptionsQuestion): string {
  return (
    question.passageZh?.trim() ||
    question.passageEnglish?.trim() ||
    question.passagePinyin?.trim() ||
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
}): ListenChooseOptionsSubmitResult {
  const { sortedQuestions, selectionsByQuestion } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return selectionsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  let correctCount = 0;
  const wrongQuestions: ListenChooseOptionsSubmitResult["wrongQuestions"] = [];

  for (const question of sortedQuestions) {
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
      questionOrder: question.order,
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

  const evaluation = useMemo(
    () =>
      evaluateSelections({
        sortedQuestions,
        selectionsByQuestion,
      }),
    [selectionsByQuestion, sortedQuestions],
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
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white/90 p-3 shadow-sm sm:p-4 lg:gap-1.5 lg:p-3">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        toggles={[
          {
            id: "show-question",
            label: "Question",
            checked: visibility.showQuestion,
            onChange: (showQuestion) => onVisibilityChange({ showQuestion }),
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
            "relative grid gap-1 rounded-md border p-2 pr-16 lg:gap-0.5 lg:p-1.5 lg:pr-14",
            PRACTICE_EXAMPLE_THEME.row,
          )}
        >
          <div className="pointer-events-none absolute inset-y-0 right-2 flex flex-col items-end justify-center gap-0.5">
            <span className="text-2xl font-medium tracking-tight text-fuchsia-300">
              EX
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-fuchsia-500">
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

          {visibility.showQuestion ? (
            <>
              {resolvePassagePrimary(exampleQuestion) ? (
                <LocalizedTextStack
                  primary={resolvePassagePrimary(exampleQuestion)}
                  secondaryLines={resolvePassageSecondaryLines(
                    exampleQuestion,
                    visibility,
                  )}
                  primaryClassName="text-lg font-medium leading-tight text-stone-900"
                  secondaryClassName="text-xs leading-none text-stone-700"
                />
              ) : null}

              <LocalizedTextStack
                primary={`★ ${resolveQuestionPrimary(exampleQuestion)}`}
                secondaryLines={resolveQuestionSecondaryLines(
                  exampleQuestion,
                  visibility,
                )}
                primaryClassName="text-2xl font-medium leading-tight text-stone-900"
                secondaryClassName="text-xs leading-none text-stone-700"
              />
            </>
          ) : (
            <p className="text-[11px] font-semibold text-fuchsia-700">
              Question hidden by default. Enable Question toggle to show text.
            </p>
          )}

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

          <p className="text-[11px] font-semibold text-fuchsia-700">
            Correct example answer: {exampleResolvedAnswerLabel}
          </p>
        </section>
      ) : null}

      {sortedQuestions.length === 0 ? (
        <p className="rounded-md border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-700">
          No questions configured.
        </p>
      ) : null}

      {sortedQuestions.map((question) => {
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
              "relative grid gap-1 rounded-md border p-2 pr-16 lg:gap-0.5 lg:p-1.5 lg:pr-14",
              "border-stone-200 bg-stone-50/60",
              isCorrect ? "ring-2 ring-emerald-300" : "",
              isWrong ? "ring-2 ring-rose-300" : "",
            )}
          >
            <div className="pointer-events-none absolute inset-y-0 right-2 flex flex-col items-end justify-center gap-0.5">
              <span className="text-2xl font-medium tracking-tight text-stone-400">
                Q{question.order}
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

            {visibility.showQuestion ? (
              <>
                {resolvePassagePrimary(question) ? (
                  <LocalizedTextStack
                    primary={resolvePassagePrimary(question)}
                    secondaryLines={resolvePassageSecondaryLines(
                      question,
                      visibility,
                    )}
                    primaryClassName="text-lg font-medium leading-tight text-stone-900"
                    secondaryClassName="text-xs leading-none text-stone-700"
                  />
                ) : null}

                <LocalizedTextStack
                  primary={`★ ${resolveQuestionPrimary(question)}`}
                  secondaryLines={resolveQuestionSecondaryLines(
                    question,
                    visibility,
                  )}
                  primaryClassName="text-2xl font-medium leading-tight text-stone-900"
                  secondaryClassName="text-xs leading-none text-stone-700"
                />
              </>
            ) : (
              <p className="text-[11px] font-semibold text-stone-500">
                Question hidden by default.
              </p>
            )}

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
                className="inline-flex h-6 items-center justify-center rounded-md border border-stone-300 bg-white px-2 text-[10px] font-semibold text-stone-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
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
                <p className="text-xs font-semibold text-sky-800">
                  Answer: {question.correctOptionId ?? "-"}
                </p>
                <p
                  className={combineClasses(
                    "text-xs font-semibold",
                    isCorrect
                      ? "text-emerald-700"
                      : isWrong
                        ? "text-rose-700"
                        : "text-amber-700",
                  )}
                >
                  Your pair: {selected || "Not selected"}
                </p>
                <p className="text-[11px] leading-none text-stone-700">
                  Answer text: {correctOptionLabel}
                </p>
                {isWrong ? (
                  <p className="text-[11px] leading-none text-rose-700">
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
          className="inline-flex h-9 items-center justify-center rounded-md border border-red-300 bg-red-100 px-3 text-xs font-semibold text-red-800 transition hover:bg-red-200"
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
        <section className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm font-bold text-stone-900">Result</strong>
            <span className="rounded-md border border-red-300 bg-red-100 px-2 py-1 text-xs font-semibold text-red-800">
              Score: {evaluation.correctCount}/{evaluation.total} (
              {evaluation.scorePercent}%)
            </span>
          </div>

          {evaluation.wrongQuestions.length > 0 ? (
            <div className="grid gap-1">
              <p className="text-xs font-semibold text-rose-700">
                Wrong Answers ({evaluation.wrongQuestions.length})
              </p>
              {evaluation.wrongQuestions.map((wrong) => (
                <article
                  key={`wrong-${wrong.questionOrder}-${wrong.questionLabel}`}
                  className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1"
                >
                  <p className="text-xs font-semibold text-rose-800">
                    Q{wrong.questionOrder}: {wrong.questionLabel}
                  </p>
                  <p className="text-[11px] text-rose-700">
                    Your answer: {wrong.selectedOptionLabel}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Correct answer: {wrong.correctOptionLabel}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
              Excellent. All answers are correct.
            </p>
          )}
        </section>
      ) : null}
    </section>
  );
}
