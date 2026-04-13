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

export type ListenChoosePictureOption = {
  id: string;
  imageUrl?: string;
  label: string;
  textPinyin?: string;
  textEnglish?: string;
};

export type ListenChoosePictureQuestion = {
  id: string;
  order: number;
  promptZh?: string;
  promptPinyin?: string;
  promptEnglish?: string;
  correctOptionId?: string;
};

export type ListenChoosePictureVisibility = {
  showQuestion: boolean;
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type ListenChoosePictureSubmitResult = {
  isCorrect: boolean;
  answeredCount: number;
  total: number;
  selectionsByQuestion: Record<string, string>;
};

type ListenChoosePicturePracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  questionNumberStart?: number;
  options: ListenChoosePictureOption[];
  questions: ListenChoosePictureQuestion[];
  activityLabelZh?: string;
  activityLabelEn?: string;
  visibility: ListenChoosePictureVisibility;
  onVisibilityChange: (patch: Partial<ListenChoosePictureVisibility>) => void;
  onSubmitResult?: (result: ListenChoosePictureSubmitResult) => void;
};

const EMPTY_SELECTIONS: Record<string, string> = {};

function resolveOptionLabel(option: ListenChoosePictureOption): string {
  return option.label.trim() || option.textEnglish?.trim() || option.id;
}

function resolveQuestionPrimary(question: ListenChoosePictureQuestion): string {
  return (
    question.promptZh?.trim() ||
    question.promptEnglish?.trim() ||
    toLowercasePinyin(question.promptPinyin) ||
    "-"
  );
}

function resolveQuestionSupplementaryLines(
  question: Pick<ListenChoosePictureQuestion, "promptPinyin" | "promptEnglish">,
  visibility: ListenChoosePictureVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.promptPinyin,
    english: question.promptEnglish,
  });
}

function resolveOptionSupplementaryLines(
  option: ListenChoosePictureOption,
  visibility: ListenChoosePictureVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: option.textPinyin,
    english: option.textEnglish,
  });
}

export function ListenChoosePicturePractice({
  exerciseId,
  title,
  subtitle,
  questionNumberStart = 1,
  options,
  questions,
  activityLabelZh,
  activityLabelEn,
  visibility,
  onVisibilityChange,
  onSubmitResult,
}: ListenChoosePicturePracticeProps) {
  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );
  const resolvedQuestionNumberStart = Number.isFinite(questionNumberStart)
    ? Math.max(1, Math.trunc(questionNumberStart))
    : 1;
  const questionNumberById = useMemo(() => {
    const mapped = new Map<string, number>();
    sortedQuestions.forEach((question, index) => {
      mapped.set(question.id, resolvedQuestionNumberStart + index);
    });
    return mapped;
  }, [resolvedQuestionNumberStart, sortedQuestions]);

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
  const [activeQuestionId, setActiveQuestionId] = useState("");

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

  const activeQuestion = sortedQuestions.find(
    (question) => question.id === activeQuestionId,
  );
  const showAnswers = visibility.showAnswers || submitted;
  const resolvedActivityLabelZh =
    activityLabelZh ?? "听对话，选择与对话内容一致的图片";
  const resolvedActivityLabelEn =
    activityLabelEn ?? "Choose the right picture for each dialogue you hear.";

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    return selectionsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  const evaluate = (): ListenChoosePictureSubmitResult => {
    const total = sortedQuestions.length;
    const correctCount = sortedQuestions.reduce((sum, question) => {
      if (!question.correctOptionId) {
        return sum;
      }

      return selectionsByQuestion[question.id] === question.correctOptionId
        ? sum + 1
        : sum;
    }, 0);

    return {
      isCorrect: total > 0 && correctCount === total,
      answeredCount,
      total,
      selectionsByQuestion,
    };
  };

  function assignSelection(questionId: string, optionId: string) {
    if (submitted) {
      setSubmitted(exerciseId, false);
    }

    selectOption(exerciseId, questionId, optionId);
  }

  function assignToActiveQuestion(optionId: string) {
    if (!activeQuestion) {
      return;
    }

    assignSelection(activeQuestion.id, optionId);
  }

  return (
    <section className="exercise-mode-shell grid gap-2 rounded-md border border-stone-300 bg-white/95 dark:border-border dark:bg-card/95 p-2.5 shadow-sm sm:p-3">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        rootClassName="gap-2"
        toggleInputClassName="accent-red-600"
        toggleLabelClassName="cursor-pointer"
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

      <section className="grid gap-1 rounded-md border border-stone-300 bg-white p-3 dark:border-border dark:bg-card">
        <h4 className="text-lg font-medium tracking-tight text-stone-900 dark:text-foreground sm:text-xl">
          第 1-{sortedQuestions.length} 题: {resolvedActivityLabelZh}
        </h4>
        <p className="text-xs font-semibold text-stone-700 dark:text-muted-foreground">
          Questions 1-{sortedQuestions.length}: {resolvedActivityLabelEn}
        </p>
      </section>

      <section className="grid gap-2 rounded-md border border-stone-300 bg-stone-50/70 p-3 dark:border-border dark:bg-muted/35">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-xs uppercase tracking-wider text-stone-700 dark:text-foreground">
            Picture Bank
          </strong>
          <span className="text-[11px] font-semibold text-stone-600 dark:text-muted-foreground">
            Select a question row, then click a picture.
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((option) => {
            const isActivePick = activeQuestion
              ? selectionsByQuestion[activeQuestion.id] === option.id
              : false;

            return (
              <button
                key={`bank:${option.id}`}
                type="button"
                className={combineClasses(
                  "relative grid gap-1 rounded-md border bg-white p-2 text-left transition hover:border-primary/40 hover:bg-primary/10 dark:bg-card dark:hover:border-primary/45 dark:hover:bg-primary/16",
                  isActivePick
                    ? "border-destructive ring-2 ring-destructive/30 dark:border-destructive/45 dark:ring-destructive/35"
                    : "border-stone-300 dark:border-border",
                )}
                onClick={() => assignToActiveQuestion(option.id)}
              >
                <span className="absolute left-2 top-2 inline-flex h-6 min-w-6 items-center justify-center rounded border border-stone-300 bg-white dark:border-border dark:bg-card px-1 text-xs font-medium text-stone-800">
                  {option.id}
                </span>

                {option.imageUrl ? (
                  <img
                    src={option.imageUrl}
                    alt={resolveOptionLabel(option)}
                    className="h-48 w-full rounded-md border border-stone-200 bg-stone-100 object-contain p-1 sm:h-52 dark:border-border dark:bg-muted/45"
                  />
                ) : (
                  <div className="grid h-48 place-items-center rounded-md border border-dashed border-stone-300 bg-stone-100 dark:border-border dark:bg-muted/50 text-xs font-semibold text-stone-500 sm:h-52">
                    Picture not configured.
                  </div>
                )}

                {visibility.showQuestion ? (
                  <p className="text-sm font-semibold text-stone-700 dark:text-foreground">
                    {resolveOptionLabel(option)}
                  </p>
                ) : null}

                <LocalizedTextStack
                  secondaryLines={resolveOptionSupplementaryLines(
                    option,
                    visibility,
                  )}
                  secondaryClassName="text-[11px] text-stone-600"
                />
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid gap-1 rounded-md border border-stone-300 bg-white p-3 dark:border-border dark:bg-card">
        <div className="relative flex items-center justify-between gap-2">
          <strong className="text-xs uppercase tracking-wider text-stone-700 dark:text-foreground">
            Example
          </strong>

          <div className="pointer-events-none absolute right-0 top-0 flex flex-col items-end gap-0">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              EX
            </span>
          </div>

          <span className="inline-flex h-8 w-8 items-center justify-center rounded border border-stone-400 bg-stone-50 text-sm font-medium text-stone-700 dark:border-border dark:bg-muted dark:text-foreground">
            D
          </span>
        </div>
        <LocalizedTextStack
          primary="例如: 先点击题号，再从上面的图片中选择字母。"
          secondaryLines={[
            "Example: Select a question number first, then click a picture letter.",
          ]}
          primaryClassName="text-3xl font-medium leading-tight text-stone-900"
          secondaryClassName="text-sm leading-snug text-stone-700"
        />
      </section>

      <section className="grid gap-2 rounded-md border border-stone-300 bg-white p-3 dark:border-border dark:bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-xs uppercase tracking-wider text-stone-700 dark:text-foreground">
            Answer Sheet
          </strong>
          <span className="text-[11px] font-semibold text-stone-600 dark:text-muted-foreground">
            {answeredCount}/{sortedQuestions.length} answered
          </span>
        </div>

        {sortedQuestions.map((question) => {
          const displayQuestionNumber = questionNumberById.get(question.id) ?? 0;
          const selected = selectionsByQuestion[question.id] ?? "";
          const isActive = question.id === activeQuestionId;
          const isCorrect =
            showAnswers &&
            Boolean(question.correctOptionId) &&
            selected === question.correctOptionId;
          const isWrong =
            showAnswers &&
            Boolean(question.correctOptionId) &&
            Boolean(selected) &&
            selected !== question.correctOptionId;

          return (
            <article
              key={question.id}
              className={combineClasses(
                "relative cursor-pointer rounded-md border border-stone-200 bg-stone-50/50 p-2 pt-5 transition dark:border-border dark:bg-muted/35",
                isActive ? "ring-2 ring-primary/35" : "",
              )}
              onClick={() => setActiveQuestionId(question.id)}
            >
              <div className="pointer-events-none absolute right-2 top-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Q{displayQuestionNumber}
                </span>
              </div>

              <PracticeResultWatermark
                visible={showAnswers}
                state={isCorrect ? "correct" : isWrong ? "wrong" : "neutral"}
              />

              <div className="grid gap-1 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                <button
                  type="button"
                  className={combineClasses(
                    "inline-flex h-8 min-w-8 items-center justify-center rounded border px-1 text-sm font-medium",
                    isActive
                      ? "border-destructive bg-destructive/15 text-destructive dark:border-destructive/45 dark:bg-destructive/20 dark:text-destructive-foreground"
                      : "border-stone-300 bg-white dark:border-border dark:bg-card text-stone-700",
                  )}
                  onClick={() => setActiveQuestionId(question.id)}
                >
                  {displayQuestionNumber}
                </button>

                <LocalizedTextStack
                  primary={
                    visibility.showQuestion
                      ? resolveQuestionPrimary(question)
                      : undefined
                  }
                  secondaryLines={resolveQuestionSupplementaryLines(
                    question,
                    visibility,
                  )}
                  primaryClassName="text-2xl font-medium leading-tight text-stone-900"
                  secondaryClassName="text-xs text-stone-600"
                />

                <button
                  type="button"
                  className={combineClasses(
                    "inline-flex h-10 w-10 items-center justify-center rounded border text-base font-medium",
                    selected
                      ? "border-destructive bg-destructive/15 text-destructive dark:border-destructive/45 dark:bg-destructive/20 dark:text-destructive-foreground"
                      : "border-stone-300 bg-white dark:border-border dark:bg-card text-stone-400",
                  )}
                  onClick={() => setActiveQuestionId(question.id)}
                  aria-label={`Selected answer for question ${displayQuestionNumber}`}
                >
                  {selected || " "}
                </button>
              </div>

              {showAnswers && question.correctOptionId ? (
                <p className="mt-1 text-xs font-semibold text-primary">
                  Correct answer: {question.correctOptionId}
                </p>
              ) : null}
            </article>
          );
        })}
      </section>

      <section className="grid gap-2 rounded-md border border-stone-300 bg-stone-50/70 p-3 dark:border-border dark:bg-muted/35">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-700 dark:text-foreground">
            Active question: {activeQuestion ? (questionNumberById.get(activeQuestion.id) ?? "-") : "-"}
          </span>
          <button
            type="button"
            className="inline-flex h-8 items-center justify-center rounded-md border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-700 transition hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-60 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/16 dark:hover:text-primary-foreground"
            disabled={
              !activeQuestion || !selectionsByQuestion[activeQuestion.id]
            }
            onClick={() => {
              if (!activeQuestion) {
                return;
              }
              assignSelection(activeQuestion.id, "");
            }}
          >
            Clear answer
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {options.map((option) => {
            const isActiveSelection = activeQuestion
              ? selectionsByQuestion[activeQuestion.id] === option.id
              : false;

            return (
              <button
                key={`picker:${option.id}`}
                type="button"
                className={combineClasses(
                  "inline-flex h-8 min-w-8 items-center justify-center rounded border px-2 text-sm font-medium transition",
                  isActiveSelection
                    ? "border-destructive bg-destructive/15 text-destructive dark:border-destructive/45 dark:bg-destructive/20 dark:text-destructive-foreground"
                    : "border-stone-300 bg-white text-stone-700 hover:border-primary/40 hover:bg-primary/10 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/16",
                )}
                onClick={() => assignToActiveQuestion(option.id)}
                disabled={!activeQuestion}
              >
                {option.id}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-stone-200 bg-white p-3 dark:border-border dark:bg-card">
        <span className="text-xs font-semibold text-stone-600 dark:text-muted-foreground">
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


