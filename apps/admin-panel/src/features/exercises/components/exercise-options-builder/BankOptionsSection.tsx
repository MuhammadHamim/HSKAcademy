import type { Dispatch, SetStateAction } from "react";
import {
  createDefaultBankOptionsExample,
  createDefaultCanonicalOption,
  createDefaultQuestionWithAnswer,
} from "./helpers";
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
  bankOptionsExample: BankOptionsExampleDraft;
  setBankOptionsExample: Dispatch<SetStateAction<BankOptionsExampleDraft>>;
};

export function BankOptionsSection({
  optionBank,
  setOptionBank,
  questionsWithAnswers,
  setQuestionsWithAnswers,
  bankOptionsExample,
  setBankOptionsExample,
}: BankOptionsSectionProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Option Bank</p>
          <button
            type="button"
            className="admin-button"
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
                      index === optionIndex ? { ...entry, zh: value } : entry,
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
            className="admin-button"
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
                          ? { ...entry, zh: value }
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
                Question Pinyin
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
          <p className="text-sm font-semibold text-foreground">Example</p>
          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setBankOptionsExample(createDefaultBankOptionsExample());
            }}
          >
            Reset Example
          </button>
        </div>

        <p className="text-xs text-muted-foreground">
          This example is shown in learner UI before the questions.
        </p>

        <div className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5">
          <label className="space-y-1 text-xs text-muted-foreground">
            Example ZH
            <input
              value={bankOptionsExample.zh}
              onChange={(event) => {
                const value = event.target.value;
                setBankOptionsExample((prev) => ({ ...prev, zh: value }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>

          <label className="space-y-1 text-xs text-muted-foreground">
            Example EN
            <input
              value={bankOptionsExample.en}
              onChange={(event) => {
                const value = event.target.value;
                setBankOptionsExample((prev) => ({ ...prev, en: value }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>

          <label className="space-y-1 text-xs text-muted-foreground">
            Example Pinyin
            <input
              value={bankOptionsExample.pinyin}
              onChange={(event) => {
                const value = event.target.value;
                setBankOptionsExample((prev) => ({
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
              value={bankOptionsExample.answer}
              onChange={(event) => {
                const value = event.target.value.toUpperCase();
                setBankOptionsExample((prev) => ({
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
              value={bankOptionsExample.order}
              onChange={(event) => {
                const parsed = Number(event.target.value);
                setBankOptionsExample((prev) => ({
                  ...prev,
                  order: Number.isFinite(parsed) ? parsed : prev.order,
                }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
