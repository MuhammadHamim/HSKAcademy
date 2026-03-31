import { useEffect, useMemo, useState } from "react";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  PRACTICE_EXAMPLE_THEME,
  getPracticePairTheme,
  LocalizedTextStack,
  PracticeResultWatermark,
  PracticeHeader,
  combineClasses,
  resolveSecondaryLines,
} from "./shared";

export type MatchSentencesOption = {
  id: string;
  textZh?: string;
  textPinyin?: string;
  textEnglish?: string;
};

export type MatchSentencesQuestion = {
  id: string;
  order: number;
  textZh?: string;
  textPinyin?: string;
  textEnglish?: string;
  correctOptionId?: string;
};

export type MatchSentencesVisibility = {
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type MatchSentencesSubmitResult = {
  isCorrect: boolean;
  answeredCount: number;
  correctCount: number;
  total: number;
  scorePercent: number;
  assignmentsByQuestion: Record<string, string>;
  wrongPairs: Array<{
    questionOrder: number;
    questionLabel: string;
    selectedOptionLabel: string;
    correctOptionLabel: string;
  }>;
};

type MatchSentencesPracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  options: MatchSentencesOption[];
  questions: MatchSentencesQuestion[];
  exampleQuestion?: MatchSentencesQuestion;
  exampleAnswerOptionId?: string;
  visibility: MatchSentencesVisibility;
  onVisibilityChange: (patch: Partial<MatchSentencesVisibility>) => void;
  onSubmitResult?: (result: MatchSentencesSubmitResult) => void;
};

const EMPTY_ASSIGNMENTS: Record<string, string> = {};

function displayOptionPrimary(option: MatchSentencesOption): string {
  return (
    option.textZh?.trim() ||
    option.textEnglish?.trim() ||
    option.textPinyin?.trim() ||
    option.id
  );
}

function displayQuestionPrimary(question: MatchSentencesQuestion): string {
  return (
    question.textZh?.trim() ||
    question.textEnglish?.trim() ||
    question.textPinyin?.trim() ||
    "-"
  );
}

function displayQuestionSecondary(
  question: MatchSentencesQuestion,
  visibility: MatchSentencesVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.textPinyin,
    english: question.textEnglish,
  });
}

function displayOptionSecondary(
  option: MatchSentencesOption,
  visibility: MatchSentencesVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: option.textPinyin,
    english: option.textEnglish,
  });
}

function optionSelectLabel(
  option: MatchSentencesOption,
  visibility: MatchSentencesVisibility,
): string {
  const parts = [displayOptionPrimary(option)];

  if (visibility.showEnglish && option.textEnglish?.trim()) {
    parts.push(option.textEnglish.trim());
  }

  if (visibility.showPinyin && option.textPinyin?.trim()) {
    parts.push(option.textPinyin.trim());
  }

  return parts
    .filter(
      (part, index, all) => part.length > 0 && all.indexOf(part) === index,
    )
    .join(" | ");
}

function buildOptionLabelById(
  options: MatchSentencesOption[],
): Map<string, string> {
  const mapped = new Map<string, string>();
  for (const option of options) {
    mapped.set(option.id, option.id);
  }
  return mapped;
}

function evaluateAssignments(args: {
  sortedQuestions: MatchSentencesQuestion[];
  assignmentsByQuestion: Record<string, string>;
  optionLabelById: Map<string, string>;
}): MatchSentencesSubmitResult {
  const { sortedQuestions, assignmentsByQuestion, optionLabelById } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return assignmentsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  const wrongPairs: MatchSentencesSubmitResult["wrongPairs"] = [];
  let correctCount = 0;

  for (const question of sortedQuestions) {
    const selectedOptionId = assignmentsByQuestion[question.id] ?? "";
    const correctOptionId = question.correctOptionId ?? "";

    if (
      selectedOptionId &&
      correctOptionId &&
      selectedOptionId === correctOptionId
    ) {
      correctCount += 1;
      continue;
    }

    if (!selectedOptionId && !correctOptionId) {
      continue;
    }

    wrongPairs.push({
      questionOrder: question.order,
      questionLabel: displayQuestionPrimary(question),
      selectedOptionLabel: selectedOptionId
        ? (optionLabelById.get(selectedOptionId) ?? selectedOptionId)
        : "Not answered",
      correctOptionLabel: correctOptionId
        ? (optionLabelById.get(correctOptionId) ?? correctOptionId)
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
    assignmentsByQuestion,
    wrongPairs,
  };
}

export function MatchSentencesPractice({
  exerciseId,
  title,
  subtitle,
  options,
  questions,
  exampleQuestion,
  exampleAnswerOptionId,
  visibility,
  onVisibilityChange,
  onSubmitResult,
}: MatchSentencesPracticeProps) {
  const [activeQuestionId, setActiveQuestionId] = useState("");

  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );

  const questionIndexById = useMemo(() => {
    const mapped = new Map<string, number>();
    sortedQuestions.forEach((question, index) => {
      mapped.set(question.id, index);
    });
    return mapped;
  }, [sortedQuestions]);

  const questionOrderById = useMemo(() => {
    const mapped = new Map<string, number>();
    sortedQuestions.forEach((question) => {
      mapped.set(question.id, question.order);
    });
    return mapped;
  }, [sortedQuestions]);

  const optionLabelById = useMemo(
    () => buildOptionLabelById(options),
    [options],
  );

  const session = useExerciseSessionStore(
    (state) => state.matchSentencesByExercise[exerciseId],
  );
  const initSession = useExerciseSessionStore(
    (state) => state.initMatchSentencesSession,
  );
  const assignOption = useExerciseSessionStore(
    (state) => state.assignMatchSentencesOption,
  );
  const setSubmitted = useExerciseSessionStore(
    (state) => state.setMatchSentencesSubmitted,
  );
  const resetSession = useExerciseSessionStore(
    (state) => state.resetMatchSentencesSession,
  );

  useEffect(() => {
    initSession(exerciseId);
    resetSession(exerciseId);
    setActiveQuestionId("");
  }, [exerciseId, initSession, resetSession]);

  const assignmentsByQuestion =
    session?.assignmentsByQuestion ?? EMPTY_ASSIGNMENTS;
  const submitted = session?.submitted ?? false;

  useEffect(() => {
    if (sortedQuestions.length === 0) {
      setActiveQuestionId("");
      return;
    }

    setActiveQuestionId((current) => {
      if (
        current &&
        sortedQuestions.some((question) => question.id === current)
      ) {
        return current;
      }

      return sortedQuestions[0]?.id ?? "";
    });
  }, [sortedQuestions]);

  const optionOwnerById = useMemo(() => {
    const mapped = new Map<string, string>();
    for (const question of sortedQuestions) {
      const optionId = assignmentsByQuestion[question.id];
      if (optionId) {
        mapped.set(optionId, question.id);
      }
    }
    return mapped;
  }, [assignmentsByQuestion, sortedQuestions]);

  const evaluation = useMemo(
    () =>
      evaluateAssignments({
        sortedQuestions,
        assignmentsByQuestion,
        optionLabelById,
      }),
    [assignmentsByQuestion, optionLabelById, sortedQuestions],
  );

  const answeredCount = evaluation.answeredCount;

  const activeQuestion = sortedQuestions.find(
    (question) => question.id === activeQuestionId,
  );

  const handleSelectOption = (optionId: string) => {
    const targetQuestion = activeQuestion ?? sortedQuestions[0];
    if (!targetQuestion) {
      return;
    }

    if (submitted) {
      setSubmitted(exerciseId, false);
    }

    assignOption(exerciseId, targetQuestion.id, optionId);
  };

  const clearActivePair = () => {
    if (!activeQuestion) {
      return;
    }

    if (submitted) {
      setSubmitted(exerciseId, false);
    }

    assignOption(exerciseId, activeQuestion.id, "");
  };

  const showAnswer = visibility.showAnswers || submitted;
  const hideInlineAnswerDetails = submitted && evaluation.wrongPairs.length > 0;
  const exampleOptionLabel = exampleAnswerOptionId
    ? (optionLabelById.get(exampleAnswerOptionId) ?? exampleAnswerOptionId)
    : undefined;

  return (
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white/90 p-3 shadow-sm sm:p-4 lg:gap-1 lg:p-2">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        rootClassName="lg:gap-1"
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

      <div className="grid gap-2 lg:grid-cols-2 lg:gap-1">
        <section className="grid content-start gap-1.5 rounded-md border border-stone-200 bg-white p-2 shadow-sm lg:gap-1 lg:p-1.5">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-xs uppercase tracking-wider text-stone-500">
              Question Table
            </strong>
            <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-red-700">
              Pick question first
            </span>
          </div>

          {exampleQuestion ? (
            <article
              className={combineClasses(
                "relative grid gap-0.5 rounded-md border p-2 pr-16 lg:gap-0 lg:p-1.5 lg:pr-14",
                PRACTICE_EXAMPLE_THEME.row,
              )}
            >
              <div className="pointer-events-none absolute inset-y-0 right-2 flex flex-col items-end justify-center gap-0.5">
                <span className="text-2xl font-medium tracking-tight text-fuchsia-300">
                  EX
                </span>
                {exampleAnswerOptionId ? (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-fuchsia-500">
                    {exampleOptionLabel}
                  </span>
                ) : null}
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
                primary={displayQuestionPrimary(exampleQuestion)}
                secondaryLines={displayQuestionSecondary(
                  exampleQuestion,
                  visibility,
                )}
                primaryClassName="text-2xl font-medium leading-tight text-stone-900"
                secondaryClassName="text-xs leading-none font-semibold text-stone-700"
              />

              <span className="text-[11px] font-semibold text-fuchsia-700">
                Pre-paired demo answer
              </span>
            </article>
          ) : null}

          {sortedQuestions.map((question) => {
            const questionIndex = questionIndexById.get(question.id) ?? 0;
            const theme = getPracticePairTheme(questionIndex);
            const selectedOptionId = assignmentsByQuestion[question.id] ?? "";
            const correctOptionLabel = question.correctOptionId
              ? (optionLabelById.get(question.correctOptionId) ??
                question.correctOptionId)
              : "Not configured";
            const isActive = activeQuestionId === question.id;
            const isCorrect =
              showAnswer &&
              Boolean(question.correctOptionId) &&
              selectedOptionId === question.correctOptionId;
            const isWrong =
              showAnswer &&
              Boolean(selectedOptionId) &&
              Boolean(question.correctOptionId) &&
              selectedOptionId !== question.correctOptionId;
            const selectedOptionLabel = selectedOptionId
              ? (optionLabelById.get(selectedOptionId) ?? selectedOptionId)
              : "Not paired";

            return (
              <button
                key={question.id}
                type="button"
                className={combineClasses(
                  "relative group grid gap-0.5 rounded-md border p-2 pr-16 text-left transition-all duration-200 lg:gap-0 lg:p-1.5 lg:pr-14",
                  "hover:-translate-y-0.5 hover:shadow-sm",
                  selectedOptionId
                    ? theme.row
                    : "border-stone-200 bg-stone-50/70 hover:border-orange-300 hover:bg-amber-50/80",
                  isActive ? "ring-2 ring-red-300" : "",
                  isCorrect ? "ring-2 ring-emerald-300" : "",
                  isWrong ? "ring-2 ring-rose-300" : "",
                )}
                onClick={() => setActiveQuestionId(question.id)}
              >
                <div className="pointer-events-none absolute inset-y-0 right-2 flex flex-col items-end justify-center gap-0.5">
                  <span
                    className={combineClasses(
                      "text-2xl font-medium tracking-tight",
                      isActive
                        ? "text-red-300"
                        : selectedOptionId
                          ? "text-stone-400"
                          : "text-stone-300",
                    )}
                  >
                    Q{question.order}
                  </span>
                  <span
                    className={combineClasses(
                      "text-[10px] font-semibold uppercase tracking-wider",
                      selectedOptionId ? "text-stone-600" : "text-stone-400",
                    )}
                  >
                    {selectedOptionId || "-"}
                  </span>
                </div>

                <PracticeResultWatermark
                  visible={showAnswer}
                  state={isCorrect ? "correct" : isWrong ? "wrong" : "neutral"}
                />

                <LocalizedTextStack
                  primary={displayQuestionPrimary(question)}
                  secondaryLines={displayQuestionSecondary(
                    question,
                    visibility,
                  )}
                  primaryClassName="text-2xl font-medium leading-tight text-stone-900"
                  secondaryClassName="text-xs leading-none font-semibold text-stone-700"
                />

                <p
                  className={combineClasses(
                    "text-[11px] font-semibold",
                    selectedOptionId ? "text-stone-700" : "text-stone-500",
                  )}
                >
                  {selectedOptionId
                    ? `Paired: ${selectedOptionId}`
                    : "Unpaired"}
                </p>

                {showAnswer &&
                question.correctOptionId &&
                !hideInlineAnswerDetails ? (
                  <div className="grid gap-0.5">
                    <span className="text-xs font-semibold text-sky-800">
                      Answer: {correctOptionLabel}
                    </span>
                    <span
                      className={combineClasses(
                        "text-xs font-semibold",
                        isCorrect
                          ? "text-emerald-700"
                          : isWrong
                            ? "text-rose-700"
                            : "text-amber-700",
                      )}
                    >
                      Your pair: {selectedOptionLabel}
                    </span>
                  </div>
                ) : null}
              </button>
            );
          })}
        </section>

        <aside className="grid content-start gap-1.5 rounded-md border border-stone-200 bg-white p-1.5 shadow-sm lg:gap-1 lg:p-1">
          <strong className="text-xs uppercase tracking-wider text-stone-500">
            Option Bank
          </strong>
          <p className="text-xs text-stone-600">
            Select a question card, then choose an option card. Both halves are
            linked by unique pair colors.
          </p>

          <div className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5">
            <p className="text-xs font-semibold text-red-800">
              Active: {activeQuestion ? `Q${activeQuestion.order}` : "None"}
            </p>
          </div>

          {options.map((option) => {
            const ownerQuestionId = optionOwnerById.get(option.id);
            const ownerIndex = ownerQuestionId
              ? (questionIndexById.get(ownerQuestionId) ?? 0)
              : -1;
            const ownerTheme =
              ownerIndex >= 0 ? getPracticePairTheme(ownerIndex) : undefined;
            const isOwnedByActive = Boolean(
              activeQuestion && ownerQuestionId === activeQuestion.id,
            );
            const isExample = exampleAnswerOptionId === option.id;
            const ownerOrder = ownerQuestionId
              ? questionOrderById.get(ownerQuestionId)
              : undefined;
            const effectiveTheme = isExample
              ? PRACTICE_EXAMPLE_THEME
              : ownerTheme;

            return (
              <button
                key={option.id}
                type="button"
                className={combineClasses(
                  "relative group grid gap-0.5 rounded-md border p-2 pr-16 text-left transition-all duration-200 lg:gap-0 lg:p-1.5 lg:pr-14",
                  "hover:-translate-y-0.5 hover:shadow-sm",
                  effectiveTheme
                    ? effectiveTheme.option
                    : "border-stone-200 bg-stone-50",
                  isOwnedByActive ? "ring-2 ring-red-300" : "",
                  !activeQuestion
                    ? "cursor-not-allowed opacity-80"
                    : "hover:border-orange-300 hover:bg-amber-50/80",
                )}
                disabled={!activeQuestion}
                onClick={() => handleSelectOption(option.id)}
              >
                <div className="pointer-events-none absolute inset-y-0 right-2 flex flex-col items-end justify-center gap-0.5">
                  <span
                    className={combineClasses(
                      "text-2xl font-medium tracking-tight",
                      isOwnedByActive
                        ? "text-red-300"
                        : effectiveTheme
                          ? "text-stone-400"
                          : "text-stone-300",
                    )}
                  >
                    {option.id}
                  </span>
                  {typeof ownerOrder === "number" ? (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-600">
                      Q{ownerOrder}
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                      -
                    </span>
                  )}
                </div>

                <LocalizedTextStack
                  primary={displayOptionPrimary(option)}
                  secondaryLines={displayOptionSecondary(option, visibility)}
                  primaryClassName="text-xl font-medium leading-tight text-stone-900"
                  secondaryClassName="text-[11px] leading-none text-stone-700"
                />

                <p
                  className={combineClasses(
                    "text-[11px] font-semibold",
                    typeof ownerOrder === "number"
                      ? "text-stone-700"
                      : "text-stone-500",
                  )}
                >
                  {typeof ownerOrder === "number"
                    ? `Paired with Q${ownerOrder}`
                    : "Unpaired"}
                </p>

                {isExample ? (
                  <span className="text-[10px] font-semibold text-fuchsia-700">
                    Example pair reference
                  </span>
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-amber-300 bg-linear-to-r from-amber-100 to-orange-100 px-2.5 text-xs font-semibold text-amber-800 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-400 hover:from-amber-200 hover:to-orange-200 hover:text-orange-900 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 lg:h-7 lg:px-2"
            disabled={
              !activeQuestion || !assignmentsByQuestion[activeQuestion.id]
            }
            onClick={clearActivePair}
          >
            Clear Active Pair
          </button>
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 lg:gap-1">
        <span className="text-xs font-semibold text-stone-600">
          {answeredCount}/{sortedQuestions.length} matched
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

          {evaluation.wrongPairs.length > 0 ? (
            <div className="grid gap-1">
              <p className="text-xs font-semibold text-rose-700">
                Wrong Answers ({evaluation.wrongPairs.length})
              </p>
              {evaluation.wrongPairs.map((wrong) => (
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
              Excellent. All pairs are correct.
            </p>
          )}
        </section>
      ) : null}
    </section>
  );
}
