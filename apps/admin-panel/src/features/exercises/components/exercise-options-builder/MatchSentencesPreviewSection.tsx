import { useMemo, useState } from "react";
import { toOrderLetter } from "./helpers";
import type {
  BankOptionsExampleDraft,
  CanonicalOptionDraft,
  QuestionWithAnswerDraft,
} from "./types";

type MatchSentencesOption = {
  id: string;
  textZh?: string;
  textEnglish?: string;
  textPinyin?: string;
};

type MatchSentencesQuestion = {
  id: string;
  order: number;
  textZh?: string;
  textEnglish?: string;
  textPinyin?: string;
  correctOptionId?: string;
};

type MatchSentencesVisibility = {
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

type MatchSentencesPreviewSectionProps = {
  optionBank: CanonicalOptionDraft[];
  questionsWithAnswers: QuestionWithAnswerDraft[];
  bankOptionsExample: BankOptionsExampleDraft;
};

const DEFAULT_VISIBILITY: MatchSentencesVisibility = {
  showPinyin: false,
  showEnglish: false,
  showAnswers: false,
};

function normalizeOptionId(rawId: string, index: number): string {
  const normalized = rawId.trim().toUpperCase();
  return normalized || toOrderLetter(index);
}

function resolveQuestionOrder(rawOrder: number, index: number): number {
  return Number.isFinite(rawOrder)
    ? Math.max(1, Math.trunc(rawOrder))
    : index + 1;
}

function hasAnyText(values: Array<string | undefined>): boolean {
  return values.some((value) => Boolean(value?.trim()));
}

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

export function MatchSentencesPreviewSection({
  optionBank,
  questionsWithAnswers,
  bankOptionsExample,
}: MatchSentencesPreviewSectionProps) {
  const [visibility, setVisibility] =
    useState<MatchSentencesVisibility>(DEFAULT_VISIBILITY);
  const [assignmentsByQuestion, setAssignmentsByQuestion] = useState<
    Record<string, string>
  >({});
  const [submitted, setSubmitted] = useState(false);

  const normalizedOptions = useMemo<MatchSentencesOption[]>(() => {
    return optionBank
      .map((option, index) => ({
        id: normalizeOptionId(option.order, index),
        textZh: option.zh.trim() || undefined,
        textEnglish: option.en.trim() || undefined,
        textPinyin: option.pinyin.trim() || undefined,
      }))
      .filter((option) =>
        hasAnyText([option.textZh, option.textEnglish, option.textPinyin]),
      );
  }, [optionBank]);

  const normalizedQuestions = useMemo<MatchSentencesQuestion[]>(() => {
    return questionsWithAnswers
      .map((question, index) => ({
        id: `admin-preview-q-${index + 1}`,
        order: resolveQuestionOrder(question.order, index),
        textZh: question.zh.trim() || undefined,
        textEnglish: question.en.trim() || undefined,
        textPinyin: question.pinyin.trim() || undefined,
        correctOptionId: normalizeOptionId(question.answer, index),
      }))
      .filter((question) =>
        hasAnyText([
          question.textZh,
          question.textEnglish,
          question.textPinyin,
        ]),
      )
      .sort((left, right) => left.order - right.order);
  }, [questionsWithAnswers]);

  const configuredExample = useMemo<MatchSentencesQuestion | undefined>(() => {
    if (
      !hasAnyText([
        bankOptionsExample.zh,
        bankOptionsExample.en,
        bankOptionsExample.pinyin,
      ])
    ) {
      return undefined;
    }

    return {
      id: "admin-preview-example",
      order: 0,
      textZh: bankOptionsExample.zh.trim() || undefined,
      textEnglish: bankOptionsExample.en.trim() || undefined,
      textPinyin: bankOptionsExample.pinyin.trim() || undefined,
    };
  }, [bankOptionsExample.en, bankOptionsExample.pinyin, bankOptionsExample.zh]);

  const exampleQuestion = configuredExample ?? normalizedQuestions[0];
  const exampleAnswerOptionId = configuredExample
    ? normalizeOptionId(bankOptionsExample.answer, 0)
    : normalizedQuestions[0]?.correctOptionId;

  const previewQuestions = configuredExample
    ? normalizedQuestions
    : normalizedQuestions.slice(1);

  const showAnswers = visibility.showAnswers || submitted;
  const answeredCount = previewQuestions.reduce((sum, question) => {
    return assignmentsByQuestion[question.id] ? sum + 1 : sum;
  }, 0);

  return (
    <section className="space-y-3 rounded-md border border-border/60 bg-background/70 p-3">
      <div>
        <p className="text-sm font-semibold text-foreground">
          Learner Preview (Match Sentences)
        </p>
        <p className="text-xs text-muted-foreground">
          Mirrors learner behavior with inline example, option bank, and unique
          answer assignment.
        </p>
      </div>

      <div className="space-y-3 rounded-md border border-border/50 bg-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">
            Match Sentences
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-1">
              <input
                type="checkbox"
                checked={visibility.showPinyin}
                onChange={(event) =>
                  setVisibility((current) => ({
                    ...current,
                    showPinyin: event.target.checked,
                  }))
                }
              />
              Pinyin
            </label>
            <label className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-1">
              <input
                type="checkbox"
                checked={visibility.showEnglish}
                onChange={(event) =>
                  setVisibility((current) => ({
                    ...current,
                    showEnglish: event.target.checked,
                  }))
                }
              />
              English
            </label>
            <label className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-2 py-1">
              <input
                type="checkbox"
                checked={visibility.showAnswers}
                onChange={(event) =>
                  setVisibility((current) => ({
                    ...current,
                    showAnswers: event.target.checked,
                  }))
                }
              />
              Answers
            </label>
          </div>
        </div>

        {exampleQuestion ? (
          <article className="space-y-1 rounded-md border border-amber-300 bg-amber-50/60 p-3">
            <strong className="text-xs uppercase tracking-wide text-amber-700">
              Example
            </strong>
            <p className="text-sm font-semibold text-foreground">
              {displayQuestionPrimary(exampleQuestion)}
            </p>
            {visibility.showPinyin && exampleQuestion.textPinyin ? (
              <p className="text-xs text-muted-foreground">
                {exampleQuestion.textPinyin}
              </p>
            ) : null}
            {visibility.showEnglish && exampleQuestion.textEnglish ? (
              <p className="text-xs text-muted-foreground">
                {exampleQuestion.textEnglish}
              </p>
            ) : null}
            {showAnswers && exampleAnswerOptionId ? (
              <p className="text-xs font-semibold text-emerald-700">
                Answer: {exampleAnswerOptionId}
              </p>
            ) : null}
          </article>
        ) : null}

        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_14rem]">
          <div className="space-y-2">
            {previewQuestions.map((question) => {
              const selected = assignmentsByQuestion[question.id] ?? "";

              return (
                <article
                  key={question.id}
                  className="space-y-2 rounded-md border border-border/60 bg-muted/20 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-xs uppercase tracking-wide text-muted-foreground">
                      Question {question.order}
                    </strong>
                    {showAnswers && question.correctOptionId ? (
                      <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                        Correct: {question.correctOptionId}
                      </span>
                    ) : null}
                  </div>

                  <p className="text-sm font-semibold text-foreground">
                    {displayQuestionPrimary(question)}
                  </p>
                  {visibility.showPinyin && question.textPinyin ? (
                    <p className="text-xs text-muted-foreground">
                      {question.textPinyin}
                    </p>
                  ) : null}
                  {visibility.showEnglish && question.textEnglish ? (
                    <p className="text-xs text-muted-foreground">
                      {question.textEnglish}
                    </p>
                  ) : null}

                  <select
                    className="h-9 w-full rounded-md border border-border/70 bg-background px-2 text-xs font-semibold text-foreground"
                    value={selected}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setAssignmentsByQuestion((current) => {
                        const next = { ...current };

                        for (const key of Object.keys(next)) {
                          if (key !== question.id && next[key] === nextValue) {
                            delete next[key];
                          }
                        }

                        if (!nextValue) {
                          delete next[question.id];
                        } else {
                          next[question.id] = nextValue;
                        }

                        return next;
                      });
                    }}
                  >
                    <option value="">Select option</option>
                    {normalizedOptions.map((option) => (
                      <option
                        key={`${question.id}:${option.id}`}
                        value={option.id}
                      >
                        {option.id} - {optionSelectLabel(option, visibility)}
                      </option>
                    ))}
                  </select>
                </article>
              );
            })}
          </div>

          <aside className="space-y-2 rounded-md border border-border/60 bg-background p-3">
            <strong className="text-xs uppercase tracking-wide text-muted-foreground">
              Option Bank
            </strong>
            {normalizedOptions.map((option) => (
              <div
                key={option.id}
                className="rounded-md border border-border/60 bg-muted/20 px-2 py-1"
              >
                <p className="text-xs font-semibold text-foreground">
                  {option.id}. {displayOptionPrimary(option)}
                </p>
                {visibility.showPinyin && option.textPinyin ? (
                  <p className="text-[11px] text-muted-foreground">
                    {option.textPinyin}
                  </p>
                ) : null}
                {visibility.showEnglish && option.textEnglish ? (
                  <p className="text-[11px] text-muted-foreground">
                    {option.textEnglish}
                  </p>
                ) : null}
              </div>
            ))}
          </aside>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            {answeredCount}/{previewQuestions.length} matched
          </span>
          <button
            type="button"
            className="admin-button h-8 w-full px-3 text-xs sm:w-auto"
            onClick={() => setSubmitted(true)}
          >
            Submit Preview
          </button>
        </div>
      </div>
    </section>
  );
}
