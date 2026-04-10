import type { Dispatch, SetStateAction } from "react";
import {
  autofillPinyinFromZh,
  createDefaultBankOptionsExample,
  createDefaultCanonicalOption,
  createDefaultQuestionWithAnswer,
} from "./helpers";
import {
  removeDraftAtIndex,
  resetDraftAtIndex,
  updateDraftAtIndex,
} from "./exampleDraftList";
import type {
  BankOptionsExampleDraft,
  CanonicalOptionDraft,
  QuestionWithAnswerDraft,
} from "./types";

type BankOptionsSectionProps = {
  optionBank: CanonicalOptionDraft[];
  setOptionBank: Dispatch<SetStateAction<CanonicalOptionDraft[]>>;
  questionsWithAnswers: QuestionWithAnswerDraft[];
  setQuestionsWithAnswers: Dispatch<SetStateAction<QuestionWithAnswerDraft[]>>;
  bankOptionsExamples: BankOptionsExampleDraft[];
  setBankOptionsExamples: Dispatch<SetStateAction<BankOptionsExampleDraft[]>>;
};

export function BankOptionsSection({
  optionBank,
  setOptionBank,
  questionsWithAnswers,
  setQuestionsWithAnswers,
  bankOptionsExamples,
  setBankOptionsExamples,
}: BankOptionsSectionProps) {
  const actionButtonClass =
    "admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50";

  const appendExample = () => {
    setBankOptionsExamples((prev) => [
      ...prev,
      createDefaultBankOptionsExample(),
    ]);
  };

  const updateExampleAt = (
    exampleIndex: number,
    updater: (draft: BankOptionsExampleDraft) => BankOptionsExampleDraft,
  ) => {
    setBankOptionsExamples((prev) =>
      updateDraftAtIndex(prev, exampleIndex, updater),
    );
  };

  const resetExampleAt = (exampleIndex: number) => {
    setBankOptionsExamples((prev) =>
      resetDraftAtIndex(prev, exampleIndex, createDefaultBankOptionsExample),
    );
  };

  const removeExampleAt = (exampleIndex: number) => {
    setBankOptionsExamples((prev) => removeDraftAtIndex(prev, exampleIndex));
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Option Bank</p>
          <button
            type="button"
            className={actionButtonClass}
            onClick={() => {
              setOptionBank((prev) => [
                ...prev,
                createDefaultCanonicalOption(prev.length),
              ]);
            }}
          >
            Add Bank Option
          </button>
        </div>

        {optionBank.map((option, optionIndex) => (
          <div
            key={`bank-option-${optionIndex}`}
            className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5"
          >
            <label className="space-y-1 text-xs text-muted-foreground">
              Order
              <input
                value={option.order}
                onChange={(event) => {
                  const value = event.target.value.toUpperCase();
                  setOptionBank((prev) =>
                    prev.map((entry, index) =>
                      index === optionIndex
                        ? { ...entry, order: value }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              ZH
              <input
                value={option.zh}
                onChange={(event) => {
                  const value = event.target.value;
                  setOptionBank((prev) =>
                    prev.map((entry, index) =>
                      index === optionIndex
                        ? {
                            ...entry,
                            zh: value,
                            pinyin: autofillPinyinFromZh(value, entry.pinyin),
                          }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Pinyin
              <input
                value={option.pinyin}
                onChange={(event) => {
                  const value = event.target.value;
                  setOptionBank((prev) =>
                    prev.map((entry, index) =>
                      index === optionIndex
                        ? { ...entry, pinyin: value }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              EN
              <input
                value={option.en}
                onChange={(event) => {
                  const value = event.target.value;
                  setOptionBank((prev) =>
                    prev.map((entry, index) =>
                      index === optionIndex ? { ...entry, en: value } : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                className="admin-button h-10 w-full"
                disabled={optionBank.length === 1}
                onClick={() => {
                  setOptionBank((prev) =>
                    prev.filter((_, index) => index !== optionIndex),
                  );
                }}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Questions</p>
          <button
            type="button"
            className={actionButtonClass}
            onClick={() => {
              setQuestionsWithAnswers((prev) => [
                ...prev,
                createDefaultQuestionWithAnswer(prev.length),
              ]);
            }}
          >
            Add Question
          </button>
        </div>

        {questionsWithAnswers.map((question, questionIndex) => (
          <div
            key={`bank-question-${questionIndex}`}
            className="space-y-2 rounded-md border border-border/50 bg-background p-2"
          >
            <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
              Question {questionIndex + 1}
            </span>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-5">
              <label className="space-y-1 text-xs text-muted-foreground">
                Question ZH
                <input
                  value={question.zh}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithAnswers((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? {
                              ...entry,
                              zh: value,
                              pinyin: autofillPinyinFromZh(value, entry.pinyin),
                            }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Question EN
                <input
                  value={question.en}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithAnswers((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, en: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Pinyin
                <input
                  value={question.pinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithAnswers((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, pinyin: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Answer (A-F)
                <input
                  value={question.answer}
                  onChange={(event) => {
                    const value = event.target.value.toUpperCase();
                    setQuestionsWithAnswers((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, answer: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  className="admin-button h-10 w-full"
                  disabled={questionsWithAnswers.length === 1}
                  onClick={() => {
                    setQuestionsWithAnswers((prev) =>
                      prev.filter((_, index) => index !== questionIndex),
                    );
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Examples</p>
          <button
            type="button"
            className={actionButtonClass}
            onClick={() => {
              appendExample();
            }}
          >
            Add Example
          </button>
        </div>

        <p className="text-xs text-muted-foreground">
          Examples are shown in learner UI before the questions.
        </p>

        {bankOptionsExamples.map((example, exampleIndex) => (
          <div
            key={`bank-example-${exampleIndex}`}
            className="space-y-2 rounded-md border border-border/50 bg-background p-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
                Example {exampleIndex + 1}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="admin-button h-8 px-2"
                  onClick={() => {
                    resetExampleAt(exampleIndex);
                  }}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="admin-button h-8 px-2"
                  disabled={bankOptionsExamples.length === 1}
                  onClick={() => {
                    removeExampleAt(exampleIndex);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-5">
              <label className="space-y-1 text-xs text-muted-foreground">
                Example ZH
                <input
                  value={example.zh}
                  onChange={(event) => {
                    const value = event.target.value;
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      zh: value,
                      pinyin: autofillPinyinFromZh(value, prev.pinyin),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                Example EN
                <input
                  value={example.en}
                  onChange={(event) => {
                    const value = event.target.value;
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      en: value,
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                Example Pinyin
                <input
                  value={example.pinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      pinyin: value,
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                Example Answer (A-F)
                <input
                  value={example.answer}
                  onChange={(event) => {
                    const value = event.target.value.toUpperCase();
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      answer: value,
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                Example Order
                <input
                  value={example.order}
                  onChange={(event) => {
                    const parsed = Number(event.target.value);
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      order: Number.isFinite(parsed) ? parsed : prev.order,
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
