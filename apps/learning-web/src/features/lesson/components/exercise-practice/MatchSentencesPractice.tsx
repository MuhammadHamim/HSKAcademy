import { useEffect, useMemo, useState } from "react";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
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
  questionNumberStart?: number;
  options: MatchSentencesOption[];
  questions: MatchSentencesQuestion[];
  exampleQuestion?: MatchSentencesQuestion;
  exampleAnswerOptionId?: string;
  visibility: MatchSentencesVisibility;
  onVisibilityChange: (patch: Partial<MatchSentencesVisibility>) => void;
  onSubmitResult?: (result: MatchSentencesSubmitResult) => void;
};

const EMPTY_ASSIGNMENTS: Record<string, string> = {};

type MatchPairTheme = {
  row: string;
  badge: string;
  option: string;
};

const MATCH_PAIR_THEMES: MatchPairTheme[] = [
  {
    row: "border-[#31a354] bg-[#e6f6ea] dark:border-[#31a354] dark:bg-[#142d1a]",
    badge:
      "border-[#31a354] bg-[#cbeed6] text-[#1f6f35] dark:border-[#31a354] dark:bg-[#1d3c24] dark:text-[#9be9b2]",
    option:
      "border-[#31a354] bg-[#e6f6ea] dark:border-[#31a354] dark:bg-[#142d1a]",
  },
  {
    row: "border-[#3b82f6] bg-[#e8f1ff] dark:border-[#3b82f6] dark:bg-[#13233b]",
    badge:
      "border-[#3b82f6] bg-[#d4e4ff] text-[#1d4ed8] dark:border-[#3b82f6] dark:bg-[#1a3156] dark:text-[#9dc2ff]",
    option:
      "border-[#3b82f6] bg-[#e8f1ff] dark:border-[#3b82f6] dark:bg-[#13233b]",
  },
  {
    row: "border-[#d4a017] bg-[#fff8dd] dark:border-[#d4a017] dark:bg-[#3b2f0a]",
    badge:
      "border-[#d4a017] bg-[#ffeeb4] text-[#8a6200] dark:border-[#d4a017] dark:bg-[#554311] dark:text-[#f7d87a]",
    option:
      "border-[#d4a017] bg-[#fff8dd] dark:border-[#d4a017] dark:bg-[#3b2f0a]",
  },
  {
    row: "border-[#8b5cf6] bg-[#f1eaff] dark:border-[#8b5cf6] dark:bg-[#23153d]",
    badge:
      "border-[#8b5cf6] bg-[#e3d3ff] text-[#5b21b6] dark:border-[#8b5cf6] dark:bg-[#311e56] dark:text-[#ccb2ff]",
    option:
      "border-[#8b5cf6] bg-[#f1eaff] dark:border-[#8b5cf6] dark:bg-[#23153d]",
  },
  {
    row: "border-[#e85d8f] bg-[#ffeaf2] dark:border-[#e85d8f] dark:bg-[#381724]",
    badge:
      "border-[#e85d8f] bg-[#ffd2e2] text-[#b42359] dark:border-[#e85d8f] dark:bg-[#4d2031] dark:text-[#ffb3cc]",
    option:
      "border-[#e85d8f] bg-[#ffeaf2] dark:border-[#e85d8f] dark:bg-[#381724]",
  },
  {
    row: "border-[#0ea5a5] bg-[#e8ffff] dark:border-[#0ea5a5] dark:bg-[#123535]",
    badge:
      "border-[#0ea5a5] bg-[#c9f3f3] text-[#0f766e] dark:border-[#0ea5a5] dark:bg-[#1b4d4d] dark:text-[#9ce6e6]",
    option:
      "border-[#0ea5a5] bg-[#e8ffff] dark:border-[#0ea5a5] dark:bg-[#123535]",
  },
];

const MATCH_EXAMPLE_THEME: MatchPairTheme = {
  row: "border-[#64748b] bg-[#f8fafc] dark:border-[#94a3b8] dark:bg-[#1f2937]",
  badge:
    "border-[#64748b] bg-[#e2e8f0] text-[#334155] dark:border-[#94a3b8] dark:bg-[#334155] dark:text-[#e2e8f0]",
  option: "border-[#64748b] bg-[#f1f5f9] dark:border-[#94a3b8] dark:bg-[#1e293b]",
};

function getMatchPairTheme(index: number): MatchPairTheme {
  return (
    MATCH_PAIR_THEMES[index % MATCH_PAIR_THEMES.length] ??
    MATCH_PAIR_THEMES[0] ??
    MATCH_EXAMPLE_THEME
  );
}

function displayOptionPrimary(option: MatchSentencesOption): string {
  return (
    option.textZh?.trim() ||
    option.textEnglish?.trim() ||
    toLowercasePinyin(option.textPinyin) ||
    option.id
  );
}

function displayQuestionPrimary(question: MatchSentencesQuestion): string {
  return (
    question.textZh?.trim() ||
    question.textEnglish?.trim() ||
    toLowercasePinyin(question.textPinyin) ||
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
    parts.push(toLowercasePinyin(option.textPinyin));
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
  questionNumberStart: number;
}): MatchSentencesSubmitResult {
  const {
    sortedQuestions,
    assignmentsByQuestion,
    optionLabelById,
    questionNumberStart,
  } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return assignmentsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  const wrongPairs: MatchSentencesSubmitResult["wrongPairs"] = [];
  let correctCount = 0;

  for (const [questionIndex, question] of sortedQuestions.entries()) {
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
      questionOrder: questionNumberStart + questionIndex,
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
  questionNumberStart = 1,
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
  const resolvedQuestionNumberStart = Number.isFinite(questionNumberStart)
    ? Math.max(1, Math.trunc(questionNumberStart))
    : 1;

  const questionIndexById = useMemo(() => {
    const mapped = new Map<string, number>();
    sortedQuestions.forEach((question, index) => {
      mapped.set(question.id, index);
    });
    return mapped;
  }, [sortedQuestions]);

  const questionOrderById = useMemo(() => {
    const mapped = new Map<string, number>();
    sortedQuestions.forEach((question, index) => {
      mapped.set(question.id, resolvedQuestionNumberStart + index);
    });
    return mapped;
  }, [resolvedQuestionNumberStart, sortedQuestions]);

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
        questionNumberStart: resolvedQuestionNumberStart,
      }),
    [
      assignmentsByQuestion,
      optionLabelById,
      resolvedQuestionNumberStart,
      sortedQuestions,
    ],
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
    <section className="exercise-mode-shell grid gap-1 rounded-md border border-stone-300 bg-white/95 p-2 shadow-sm dark:border-border dark:bg-card/95 sm:p-2.5 lg:p-2">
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

      <div className="grid gap-1.5 lg:grid-cols-2 lg:gap-1">
        <section className="grid content-start gap-1 rounded-md border border-stone-200 bg-white p-1.5 shadow-sm dark:border-border dark:bg-card lg:p-1.5">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-xs uppercase tracking-wider text-stone-500">
              Question Table
            </strong>
            <div className="flex items-center gap-1">
              <span className="rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-stone-700 dark:border-border dark:bg-muted dark:text-foreground">
                Active: {activeQuestion ? `Q${questionOrderById.get(activeQuestion.id) ?? "-"}` : "None"}
              </span>
              <span className="rounded-md border border-destructive/35 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-destructive dark:border-destructive/45 dark:bg-destructive/18">
                Pick question first
              </span>
            </div>
          </div>

          {exampleQuestion ? (
            <article
              className={combineClasses(
                "relative grid gap-0 rounded-md border p-1.5 pt-5 lg:p-1.5",
                MATCH_EXAMPLE_THEME.row,
              )}
            >
              <div className="pointer-events-none absolute right-2 top-1.5 flex flex-col items-end gap-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#334155] dark:text-[#cbd5e1]">
                  EX
                </span>
                {exampleAnswerOptionId ? (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#334155] dark:text-[#cbd5e1]">
                    {exampleOptionLabel}
                  </span>
                ) : null}
              </div>

              <span
                className={combineClasses(
                  "inline-flex w-fit rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                  MATCH_EXAMPLE_THEME.badge,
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
                primaryClassName="text-[26px] font-medium leading-tight text-stone-900"
                secondaryClassName="text-xs leading-snug font-semibold text-stone-700"
              />
            </article>
          ) : null}

          {sortedQuestions.map((question) => {
            const displayQuestionNumber = questionOrderById.get(question.id) ?? 0;
            const questionIndex = questionIndexById.get(question.id) ?? 0;
            const theme = getMatchPairTheme(questionIndex);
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
                  "relative group grid gap-0 rounded-md border p-1.5 pt-5 text-left transition-all duration-200 xl:p-1.5",
                  "hover:-translate-y-0.5 hover:shadow-sm",
                  selectedOptionId
                    ? theme.row
                    : "border-stone-200 bg-stone-50/70 hover:border-primary/45 hover:bg-primary/12 dark:border-border dark:bg-muted/35 dark:hover:border-primary/50 dark:hover:bg-primary/20",
                  isActive ? "ring-2 ring-primary/35" : "",
                  isCorrect ? "ring-2 ring-primary/35" : "",
                  isWrong ? "ring-2 ring-destructive/35" : "",
                )}
                onClick={() => setActiveQuestionId(question.id)}
              >
                <div className="pointer-events-none absolute right-2 top-1.5 flex flex-col items-end gap-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Q{displayQuestionNumber}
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
                  primaryClassName="text-[26px] font-medium leading-tight text-stone-900"
                  secondaryClassName="text-xs leading-snug font-semibold text-stone-700"
                />

                {showAnswer &&
                question.correctOptionId &&
                !hideInlineAnswerDetails ? (
                  <div className="-mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] leading-tight">
                    <span className="font-semibold text-foreground">
                      Answer: {correctOptionLabel}
                    </span>
                    <span
                      className={combineClasses(
                        "font-semibold",
                        isCorrect
                          ? "text-primary"
                          : isWrong
                            ? "text-destructive"
                            : "text-primary",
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

        <aside className="grid content-start gap-1 rounded-md border border-stone-200 bg-white p-1.5 shadow-sm dark:border-border dark:bg-card lg:p-1">
          <strong className="text-xs uppercase tracking-wider text-stone-500">
            Option Bank
          </strong>

          {options.map((option) => {
            const ownerQuestionId = optionOwnerById.get(option.id);
            const ownerIndex = ownerQuestionId
              ? (questionIndexById.get(ownerQuestionId) ?? 0)
              : -1;
            const ownerTheme =
              ownerIndex >= 0 ? getMatchPairTheme(ownerIndex) : undefined;
            const isOwnedByActive = Boolean(
              activeQuestion && ownerQuestionId === activeQuestion.id,
            );
            const isExample = exampleAnswerOptionId === option.id;
            const ownerOrder = ownerQuestionId
              ? questionOrderById.get(ownerQuestionId)
              : undefined;
            const effectiveTheme = isExample
              ? MATCH_EXAMPLE_THEME
              : ownerTheme;

            return (
              <button
                key={option.id}
                type="button"
                className={combineClasses(
                  "relative group grid gap-0 rounded-md border p-1.5 pr-16 text-left transition-all duration-200 lg:p-1.5 lg:pr-14",
                  "hover:-translate-y-0.5 hover:shadow-sm",
                  effectiveTheme
                    ? effectiveTheme.option
                    : "border-stone-200 bg-stone-50",
                  isOwnedByActive ? "ring-2 ring-primary/35" : "",
                  !activeQuestion
                    ? "cursor-not-allowed opacity-80"
                    : "hover:border-primary/45 hover:bg-primary/12 dark:hover:border-primary/50 dark:hover:bg-primary/20",
                )}
                disabled={!activeQuestion}
                onClick={() => handleSelectOption(option.id)}
              >
                <div className="pointer-events-none absolute inset-y-0 right-2 flex flex-col items-end justify-center gap-0.5">
                  <span
                    className={combineClasses(
                      "text-2xl font-medium tracking-tight",
                      isOwnedByActive
                        ? "text-destructive/80"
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
                  primaryClassName="text-[24px] font-medium leading-tight text-stone-900"
                  secondaryClassName="text-[11px] leading-snug text-stone-700"
                />
              </button>
            );
          })}

          <button
            type="button"
            className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md border border-primary/35 bg-primary/10 px-2.5 text-xs font-semibold text-primary shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/55 hover:bg-primary/18 hover:text-primary active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 dark:border-primary/45 dark:bg-primary/16 dark:text-primary-foreground dark:hover:border-primary/60 dark:hover:bg-primary/24 dark:hover:text-primary-foreground lg:h-7 lg:px-2"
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

          {evaluation.wrongPairs.length > 0 ? (
            <div className="grid gap-1">
              <p className="text-xs font-semibold text-destructive">
                Wrong Answers ({evaluation.wrongPairs.length})
              </p>
              {evaluation.wrongPairs.map((wrong) => (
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
              Excellent. All pairs are correct.
            </p>
          )}
        </section>
      ) : null}
    </section>
  );
}



