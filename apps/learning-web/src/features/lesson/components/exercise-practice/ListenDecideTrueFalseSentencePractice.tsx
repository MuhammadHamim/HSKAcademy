import { useEffect, useMemo } from "react";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  PRACTICE_EXAMPLE_THEME,
  LocalizedTextStack,
  PracticeResultWatermark,
  PracticeChoiceOptionCard,
  PracticeHeader,
  combineClasses,
  resolveSecondaryLines,
} from "./shared";
import {
  DECISION_CHOICES,
  resolveDecisionChoice,
  resolveDecisionChoiceLabel,
  type DecisionChoiceId,
} from "./trueFalseChoice.shared";

export type ListenDecideTrueFalseSentenceQuestion = {
  id: string;
  order: number;
  statementZh?: string;
  statementPinyin?: string;
  statementEnglish?: string;
  sentenceZh?: string;
  sentencePinyin?: string;
  sentenceEnglish?: string;
  correctChoiceId?: DecisionChoiceId;
};

export type ListenDecideTrueFalseSentenceVisibility = {
  showSentence: boolean;
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type ListenDecideTrueFalseSentenceSubmitResult = {
  isCorrect: boolean;
  answeredCount: number;
  correctCount: number;
  total: number;
  scorePercent: number;
  selectionsByQuestion: Record<string, string>;
  wrongQuestions: Array<{
    questionOrder: number;
    statementLabel: string;
    selectedChoiceLabel: string;
    correctChoiceLabel: string;
  }>;
};

type ListenDecideTrueFalseSentencePracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  questions: ListenDecideTrueFalseSentenceQuestion[];
  exampleQuestion?: ListenDecideTrueFalseSentenceQuestion;
  exampleAnswerChoiceId?: DecisionChoiceId;
  visibility: ListenDecideTrueFalseSentenceVisibility;
  onVisibilityChange: (
    patch: Partial<ListenDecideTrueFalseSentenceVisibility>,
  ) => void;
  onSubmitResult?: (result: ListenDecideTrueFalseSentenceSubmitResult) => void;
};

const EMPTY_SELECTIONS: Record<string, string> = {};

function resolveStatementPrimary(
  question: ListenDecideTrueFalseSentenceQuestion,
): string {
  return (
    question.statementZh?.trim() ||
    question.statementEnglish?.trim() ||
    question.statementPinyin?.trim() ||
    "-"
  );
}

function resolveSentencePrimary(
  question: ListenDecideTrueFalseSentenceQuestion,
): string {
  return (
    question.sentenceZh?.trim() ||
    question.sentenceEnglish?.trim() ||
    question.sentencePinyin?.trim() ||
    "-"
  );
}

function resolveStatementSecondaryLines(
  question: ListenDecideTrueFalseSentenceQuestion,
  visibility: ListenDecideTrueFalseSentenceVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.statementPinyin,
    english: question.statementEnglish,
  });
}

function resolveSentenceSecondaryLines(
  question: ListenDecideTrueFalseSentenceQuestion,
  visibility: ListenDecideTrueFalseSentenceVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.sentencePinyin,
    english: question.sentenceEnglish,
  });
}

function evaluateSelections(args: {
  sortedQuestions: ListenDecideTrueFalseSentenceQuestion[];
  selectionsByQuestion: Record<string, string>;
}): ListenDecideTrueFalseSentenceSubmitResult {
  const { sortedQuestions, selectionsByQuestion } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return selectionsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  let correctCount = 0;
  const wrongQuestions: ListenDecideTrueFalseSentenceSubmitResult["wrongQuestions"] =
    [];

  for (const question of sortedQuestions) {
    const selectedChoiceId = selectionsByQuestion[question.id] ?? "";
    const correctChoiceId = question.correctChoiceId ?? "";

    if (
      selectedChoiceId &&
      correctChoiceId &&
      selectedChoiceId === correctChoiceId
    ) {
      correctCount += 1;
      continue;
    }

    if (!selectedChoiceId && !correctChoiceId) {
      continue;
    }

    wrongQuestions.push({
      questionOrder: question.order,
      statementLabel: resolveStatementPrimary(question),
      selectedChoiceLabel: selectedChoiceId
        ? resolveDecisionChoiceLabel(selectedChoiceId)
        : "Not answered",
      correctChoiceLabel: correctChoiceId
        ? resolveDecisionChoiceLabel(correctChoiceId)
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

export function ListenDecideTrueFalseSentencePractice({
  exerciseId,
  title,
  subtitle,
  questions,
  exampleQuestion,
  exampleAnswerChoiceId,
  visibility,
  onVisibilityChange,
  onSubmitResult,
}: ListenDecideTrueFalseSentencePracticeProps) {
  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );

  const session = useExerciseSessionStore(
    (state) => state.listenDecideTrueFalseSentenceByExercise[exerciseId],
  );
  const initSession = useExerciseSessionStore(
    (state) => state.initListenDecideTrueFalseSentenceSession,
  );
  const selectChoice = useExerciseSessionStore(
    (state) => state.selectListenDecideTrueFalseSentenceChoice,
  );
  const setSubmitted = useExerciseSessionStore(
    (state) => state.setListenDecideTrueFalseSentenceSubmitted,
  );
  const resetSession = useExerciseSessionStore(
    (state) => state.resetListenDecideTrueFalseSentenceSession,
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

  const exampleResolvedAnswerChoiceId =
    exampleAnswerChoiceId ?? exampleQuestion?.correctChoiceId;
  const exampleResolvedAnswerLabel = resolveDecisionChoiceLabel(
    exampleResolvedAnswerChoiceId,
  );
  const hideInlineAnswerDetails =
    submitted && evaluation.wrongQuestions.length > 0;

  return (
    <section className="grid gap-2 rounded-md border border-stone-200 bg-white/90 p-3 shadow-sm sm:p-4 lg:gap-1.5 lg:p-3">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        toggles={[
          {
            id: "show-sentence",
            label: "Sentence",
            checked: visibility.showSentence,
            onChange: (showSentence) => onVisibilityChange({ showSentence }),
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
              {resolveDecisionChoice(exampleResolvedAnswerChoiceId)?.marker ||
                "-"}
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
            primary={`* ${resolveStatementPrimary(exampleQuestion)}`}
            secondaryLines={resolveStatementSecondaryLines(
              exampleQuestion,
              visibility,
            )}
            primaryClassName="text-2xl font-medium leading-tight text-stone-900"
            secondaryClassName="text-xs leading-snug text-stone-700"
          />

          {visibility.showSentence ? (
            <div className="rounded-md border border-fuchsia-300/80 bg-fuchsia-50/70 p-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-fuchsia-700">
                Sentence
              </p>
              <LocalizedTextStack
                primary={resolveSentencePrimary(exampleQuestion)}
                secondaryLines={resolveSentenceSecondaryLines(
                  exampleQuestion,
                  visibility,
                )}
                primaryClassName="text-2xl font-medium leading-tight text-fuchsia-900"
                secondaryClassName="text-[11px] leading-snug text-fuchsia-800"
              />
            </div>
          ) : (
            <p className="text-[11px] font-semibold text-fuchsia-700">
              Sentence hidden by default. Enable Sentence toggle to show text.
            </p>
          )}

          <div className="grid gap-1 sm:grid-cols-2">
            {DECISION_CHOICES.map((choice) => (
              <PracticeChoiceOptionCard
                key={`example:${choice.id}`}
                id={choice.marker}
                primary={choice.primary}
                secondaryLines={resolveSecondaryLines({
                  showPinyin: visibility.showPinyin,
                  showEnglish: visibility.showEnglish,
                  pinyin: choice.pinyin,
                  english: choice.english,
                })}
                themeClass={choice.optionThemeClass}
                selected={choice.id === exampleResolvedAnswerChoiceId}
              />
            ))}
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
        const selectedChoiceId = selectionsByQuestion[question.id] ?? "";
        const selectedChoice = resolveDecisionChoice(selectedChoiceId);
        const selectedMarker = selectedChoice?.marker ?? "-";

        const correctChoice = resolveDecisionChoice(question.correctChoiceId);
        const isCorrect =
          showAnswer &&
          Boolean(question.correctChoiceId) &&
          selectedChoiceId === question.correctChoiceId;
        const isWrong =
          showAnswer &&
          Boolean(question.correctChoiceId) &&
          Boolean(selectedChoiceId) &&
          selectedChoiceId !== question.correctChoiceId;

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
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-600">
                {selectedMarker}
              </span>
            </div>

            <PracticeResultWatermark
              visible={showAnswer}
              state={isCorrect ? "correct" : isWrong ? "wrong" : "neutral"}
            />

            <LocalizedTextStack
              primary={`* ${resolveStatementPrimary(question)}`}
              secondaryLines={resolveStatementSecondaryLines(
                question,
                visibility,
              )}
              primaryClassName="text-2xl font-medium leading-tight text-stone-900"
              secondaryClassName="text-xs leading-snug text-stone-700"
            />

            {visibility.showSentence ? (
              <div className="rounded-md border border-stone-300/80 bg-stone-100/70 p-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-700">
                  Sentence
                </p>
                <LocalizedTextStack
                  primary={resolveSentencePrimary(question)}
                  secondaryLines={resolveSentenceSecondaryLines(
                    question,
                    visibility,
                  )}
                  primaryClassName="text-2xl font-medium leading-tight text-stone-900"
                  secondaryClassName="text-[11px] leading-snug text-stone-700"
                />
              </div>
            ) : (
              <p className="text-[11px] font-semibold text-stone-500">
                Sentence hidden by default.
              </p>
            )}

            <div className="grid gap-1 sm:grid-cols-2">
              {DECISION_CHOICES.map((choice) => {
                const isSelected = selectedChoiceId === choice.id;

                return (
                  <PracticeChoiceOptionCard
                    key={`${question.id}:${choice.id}`}
                    id={choice.marker}
                    primary={choice.primary}
                    secondaryLines={resolveSecondaryLines({
                      showPinyin: visibility.showPinyin,
                      showEnglish: visibility.showEnglish,
                      pinyin: choice.pinyin,
                      english: choice.english,
                    })}
                    themeClass={choice.optionThemeClass}
                    selected={isSelected}
                    onSelect={() => {
                      if (submitted) {
                        setSubmitted(exerciseId, false);
                      }

                      selectChoice(exerciseId, question.id, choice.id);
                    }}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <p
                className={combineClasses(
                  "text-[11px] font-semibold",
                  selectedChoiceId ? "text-stone-700" : "text-stone-500",
                )}
              >
                {selectedChoiceId
                  ? `Selected: ${resolveDecisionChoiceLabel(selectedChoiceId)}`
                  : "Not selected"}
              </p>
              <button
                type="button"
                className="inline-flex h-6 items-center justify-center rounded-md border border-stone-300 bg-white px-2 text-[10px] font-semibold text-stone-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!selectedChoiceId}
                onClick={() => {
                  if (submitted) {
                    setSubmitted(exerciseId, false);
                  }

                  selectChoice(exerciseId, question.id, "");
                }}
              >
                Reset
              </button>
            </div>

            {showAnswer && !hideInlineAnswerDetails ? (
              <div className="grid gap-0.5">
                <p className="text-xs font-semibold text-sky-800">
                  Answer:{" "}
                  {correctChoice
                    ? `${correctChoice.marker} ${correctChoice.primary}`
                    : "-"}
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
                  Your answer:{" "}
                  {selectedChoice
                    ? `${selectedChoice.marker} ${selectedChoice.primary}`
                    : "Not selected"}
                </p>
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
                  key={`wrong-${wrong.questionOrder}-${wrong.statementLabel}`}
                  className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1"
                >
                  <p className="text-xs font-semibold text-rose-800">
                    Q{wrong.questionOrder}: {wrong.statementLabel}
                  </p>
                  <p className="text-[11px] text-rose-700">
                    Your answer: {wrong.selectedChoiceLabel}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Correct answer: {wrong.correctChoiceLabel}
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
