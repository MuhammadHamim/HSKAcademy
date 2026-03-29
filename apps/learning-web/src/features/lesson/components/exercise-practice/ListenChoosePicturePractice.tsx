import { useEffect, useMemo } from "react";
import { useExerciseSessionStore } from "@/stores/exerciseSession.store";
import {
  ChoiceBadge,
  LocalizedTextStack,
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
  options: ListenChoosePictureOption[];
  questions: ListenChoosePictureQuestion[];
  visibility: ListenChoosePictureVisibility;
  onVisibilityChange: (patch: Partial<ListenChoosePictureVisibility>) => void;
  onSubmitResult?: (result: ListenChoosePictureSubmitResult) => void;
};

const EMPTY_SELECTIONS: Record<string, string> = {};

function resolveOptionLabel(option: ListenChoosePictureOption): string {
  return option.label.trim() || option.textEnglish?.trim() || option.id;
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
  options,
  questions,
  visibility,
  onVisibilityChange,
  onSubmitResult,
}: ListenChoosePicturePracticeProps) {
  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );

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

  return (
    <section className="grid gap-3 rounded-md border border-stone-200 bg-white/90 p-4 shadow-sm sm:p-5">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        rootClassName="gap-3"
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

      {sortedQuestions.map((question) => {
        const selected = selectionsByQuestion[question.id] ?? "";
        const showAnswers = visibility.showAnswers || submitted;
        const questionSecondaryLines = resolveQuestionSupplementaryLines(
          question,
          visibility,
        );
        const questionPrimary = visibility.showQuestion
          ? question.promptZh ?? "-"
          : undefined;

        return (
          <article
            key={question.id}
            className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/60 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <strong className="text-xs uppercase tracking-wider text-stone-500">
                Question {question.order}
              </strong>
              {showAnswers && question.correctOptionId ? (
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                  Correct: {question.correctOptionId}
                </span>
              ) : null}
            </div>

            <LocalizedTextStack
              primary={questionPrimary}
              secondaryLines={questionSecondaryLines}
              primaryClassName="text-sm font-semibold text-stone-900"
              secondaryClassName="text-xs text-stone-600"
            />

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {options.map((option) => {
                const isSelected = selected === option.id;
                const isCorrect = option.id === question.correctOptionId;

                return (
                  <button
                    key={`${question.id}:${option.id}`}
                    type="button"
                    className={combineClasses(
                      "grid gap-1 rounded-md border p-2 text-left transition",
                      isSelected
                        ? "border-red-300 bg-red-100"
                        : "border-stone-200 bg-white hover:border-red-200 hover:bg-red-50",
                      showAnswers && isCorrect ? "ring-2 ring-emerald-200" : "",
                    )}
                    onClick={() => {
                      selectOption(exerciseId, question.id, option.id);
                    }}
                  >
                    {option.imageUrl ? (
                      <img
                        src={option.imageUrl}
                        alt={resolveOptionLabel(option)}
                        className="h-24 w-full rounded object-cover"
                      />
                    ) : null}
                    <div className="flex items-center gap-2">
                      <ChoiceBadge id={option.id} className="rounded" />
                      <span className="text-xs font-semibold text-stone-800">
                        {resolveOptionLabel(option)}
                      </span>
                    </div>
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

            {selected ? (
              <p className="text-xs text-stone-600">Selected: {selected}</p>
            ) : null}
          </article>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold text-stone-600">
          {answeredCount}/{sortedQuestions.length} answered
        </span>
        <button
          type="button"
          className="inline-flex h-9 items-center justify-center rounded-md border border-red-300 bg-red-100 px-3 text-xs font-semibold text-red-800 transition hover:bg-red-200"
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
