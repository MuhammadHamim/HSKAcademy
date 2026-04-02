import { useEffect, useMemo } from "react";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  PRACTICE_EXAMPLE_THEME,
  ChoiceBadge,
  LocalizedTextStack,
  PracticeResultWatermark,
  PracticeHeader,
  combineClasses,
  getPracticePairTheme,
  resolveSecondaryLines,
} from "./shared";

export type ReadChoosePictureOption = {
  id: string;
  imageUrl?: string;
  label: string;
  textPinyin?: string;
  textEnglish?: string;
};

export type ReadChoosePictureQuestion = {
  id: string;
  order: number;
  promptZh?: string;
  promptPinyin?: string;
  promptEnglish?: string;
  correctOptionId?: string;
};

export type ReadChoosePictureVisibility = {
  showQuestion: boolean;
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type ReadChoosePictureSubmitResult = {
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

type ReadChoosePicturePracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  options: ReadChoosePictureOption[];
  questions: ReadChoosePictureQuestion[];
  exampleQuestion?: ReadChoosePictureQuestion;
  exampleAnswerOptionId?: string;
  visibility: ReadChoosePictureVisibility;
  onVisibilityChange: (patch: Partial<ReadChoosePictureVisibility>) => void;
  onSubmitResult?: (result: ReadChoosePictureSubmitResult) => void;
};

const EMPTY_SELECTIONS: Record<string, string> = {};

function resolveOptionLabel(option: ReadChoosePictureOption): string {
  return option.label.trim() || option.textEnglish?.trim() || option.id;
}

function isGenericOptionLabel(option: ReadChoosePictureOption): boolean {
  const normalized = resolveOptionLabel(option).trim().toLowerCase();
  return normalized === `option ${option.id.toLowerCase()}`;
}

function resolveQuestionPrimary(question: ReadChoosePictureQuestion): string {
  return (
    question.promptZh?.trim() ||
    question.promptEnglish?.trim() ||
    question.promptPinyin?.trim() ||
    "-"
  );
}

function resolveQuestionSecondaryLines(
  question: ReadChoosePictureQuestion,
  visibility: ReadChoosePictureVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.promptPinyin,
    english: question.promptEnglish,
  });
}

function resolveOptionSecondaryLines(
  option: ReadChoosePictureOption,
  visibility: ReadChoosePictureVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: option.textPinyin,
    english: option.textEnglish,
  });
}

function resolveChoiceLabel(
  optionById: Map<string, ReadChoosePictureOption>,
  optionId: string | undefined,
): string {
  if (!optionId) {
    return "Not answered";
  }

  const option = optionById.get(optionId);
  if (!option) {
    return optionId;
  }

  const label = resolveOptionLabel(option);
  if (isGenericOptionLabel(option)) {
    return option.id;
  }

  return `${option.id} ${label}`;
}

function evaluateSelections(args: {
  sortedQuestions: ReadChoosePictureQuestion[];
  selectionsByQuestion: Record<string, string>;
  optionById: Map<string, ReadChoosePictureOption>;
}): ReadChoosePictureSubmitResult {
  const { sortedQuestions, selectionsByQuestion, optionById } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return selectionsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  let correctCount = 0;
  const wrongQuestions: ReadChoosePictureSubmitResult["wrongQuestions"] = [];

  for (const question of sortedQuestions) {
    const selectedOptionId = selectionsByQuestion[question.id] ?? "";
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

    wrongQuestions.push({
      questionOrder: question.order,
      questionLabel: resolveQuestionPrimary(question),
      selectedOptionLabel: resolveChoiceLabel(optionById, selectedOptionId),
      correctOptionLabel: resolveChoiceLabel(optionById, correctOptionId),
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

export function ReadChoosePicturePractice({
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
}: ReadChoosePicturePracticeProps) {
  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );

  const optionById = useMemo(() => {
    const mapped = new Map<string, ReadChoosePictureOption>();
    options.forEach((option) => {
      mapped.set(option.id, option);
    });
    return mapped;
  }, [options]);

  const session = useExerciseSessionStore(
    (state) => state.listenChoosePictureByExercise[exerciseId],
  );
  const initSession = useExerciseSessionStore(
    (state) => state.initListenChoosePictureSession,
  );
  const selectOption = useExerciseSessionStore(
    (state) => state.selectListenChoosePictureOption,
  );
  const setSubmitted = useExerciseSessionStore(
    (state) => state.setListenChoosePictureSubmitted,
  );
  const resetSession = useExerciseSessionStore(
    (state) => state.resetListenChoosePictureSession,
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
        optionById,
      }),
    [optionById, selectionsByQuestion, sortedQuestions],
  );

  const exampleAnswerLabel = resolveChoiceLabel(
    optionById,
    exampleAnswerOptionId ?? exampleQuestion?.correctOptionId,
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

      <section className="grid gap-1.5 rounded-md border border-stone-200 bg-stone-50/70 p-2 lg:gap-1 lg:p-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-xs uppercase tracking-wider text-stone-500">
            Picture Bank (A-F)
          </strong>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-600">
            Select letter per question below
          </span>
        </div>

        {options.length === 0 ? (
          <p className="rounded-md border border-dashed border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-600">
            No pictures configured.
          </p>
        ) : null}

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {options.map((option, index) => {
            const theme = getPracticePairTheme(index);
            const secondaryLines = resolveOptionSecondaryLines(
              option,
              visibility,
            );
            const hasCustomLabel = !isGenericOptionLabel(option);

            return (
              <article
                key={option.id}
                className={combineClasses(
                  "relative grid gap-1 rounded-md border p-2 pr-14",
                  theme.option,
                )}
              >
                <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
                  <span className="text-2xl font-medium tracking-tight text-stone-400">
                    {option.id}
                  </span>
                </div>

                {option.imageUrl ? (
                  <img
                    src={option.imageUrl}
                    alt={resolveOptionLabel(option)}
                    className="h-24 w-full rounded-md border border-white/70 object-cover"
                  />
                ) : (
                  <div className="rounded-md border border-dashed border-stone-300 bg-white/80 px-3 py-2 text-xs font-semibold text-stone-600">
                    Picture not configured.
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <ChoiceBadge id={option.id} className={theme.badge} />
                  {hasCustomLabel && visibility.showQuestion ? (
                    <span className="text-xs font-semibold text-stone-800">
                      {resolveOptionLabel(option)}
                    </span>
                  ) : null}
                </div>

                {secondaryLines.length > 0 ? (
                  <LocalizedTextStack
                    secondaryLines={secondaryLines}
                    secondaryClassName="text-[11px] leading-snug text-stone-700"
                  />
                ) : null}
              </article>
            );
          })}
        </div>
      </section>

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
              {exampleAnswerOptionId ?? exampleQuestion.correctOptionId ?? "-"}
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
            <LocalizedTextStack
              primary={resolveQuestionPrimary(exampleQuestion)}
              secondaryLines={resolveQuestionSecondaryLines(
                exampleQuestion,
                visibility,
              )}
              primaryClassName="text-2xl font-medium leading-tight text-stone-900"
              secondaryClassName="text-xs leading-snug text-stone-700"
            />
          ) : (
            <p className="text-[11px] font-semibold text-fuchsia-700">
              Question hidden by default.
            </p>
          )}

          <p className="text-[11px] font-semibold text-fuchsia-700">
            Correct example answer: {exampleAnswerLabel}
          </p>
        </section>
      ) : null}

      {sortedQuestions.length === 0 ? (
        <p className="rounded-md border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-700">
          No questions configured.
        </p>
      ) : null}

      {sortedQuestions.map((question) => {
        const selectedOptionId = selectionsByQuestion[question.id] ?? "";

        const isCorrect =
          showAnswer &&
          Boolean(question.correctOptionId) &&
          selectedOptionId === question.correctOptionId;
        const isWrong =
          showAnswer &&
          Boolean(question.correctOptionId) &&
          Boolean(selectedOptionId) &&
          selectedOptionId !== question.correctOptionId;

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
                {question.order}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-600">
                {selectedOptionId || "-"}
              </span>
            </div>

            <PracticeResultWatermark
              visible={showAnswer}
              state={isCorrect ? "correct" : isWrong ? "wrong" : "neutral"}
            />

            {visibility.showQuestion ? (
              <LocalizedTextStack
                primary={resolveQuestionPrimary(question)}
                secondaryLines={resolveQuestionSecondaryLines(
                  question,
                  visibility,
                )}
                primaryClassName="text-2xl font-medium leading-tight text-stone-900"
                secondaryClassName="text-xs leading-snug text-stone-700"
              />
            ) : (
              <p className="text-[11px] font-semibold text-stone-500">
                Question hidden.
              </p>
            )}

            <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
              {options.map((option, index) => {
                const theme = getPracticePairTheme(index);
                const isSelected = selectedOptionId === option.id;

                return (
                  <button
                    key={`${question.id}:${option.id}`}
                    type="button"
                    className={combineClasses(
                      "inline-flex h-8 items-center justify-center rounded-md border text-xs font-medium tracking-wider transition",
                      isSelected
                        ? combineClasses(theme.badge, "ring-2 ring-white/80")
                        : "border-stone-300 bg-white text-stone-700 hover:border-red-300 hover:bg-red-50",
                    )}
                    onClick={() => {
                      if (submitted) {
                        setSubmitted(exerciseId, false);
                      }

                      selectOption(exerciseId, question.id, option.id);
                    }}
                  >
                    {option.id}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <p
                className={combineClasses(
                  "text-[11px] font-semibold",
                  selectedOptionId ? "text-stone-700" : "text-stone-500",
                )}
              >
                {selectedOptionId
                  ? `Selected: ${resolveChoiceLabel(optionById, selectedOptionId)}`
                  : "Not answered"}
              </p>
              <button
                type="button"
                className="inline-flex h-6 items-center justify-center rounded-md border border-stone-300 bg-white px-2 text-[10px] font-semibold text-stone-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!selectedOptionId}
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
                  Answer:{" "}
                  {resolveChoiceLabel(optionById, question.correctOptionId)}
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
                  {resolveChoiceLabel(optionById, selectedOptionId)}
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
