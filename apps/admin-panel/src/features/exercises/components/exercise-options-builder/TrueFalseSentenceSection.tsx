import type { Dispatch, SetStateAction } from "react";
import {
  autofillPinyinFromZh,
  createDefaultTrueFalseSentenceExample,
  createDefaultTrueFalseSentenceQuestion,
} from "./helpers";
import {
  removeDraftAtIndex,
  resetDraftAtIndex,
  updateDraftAtIndex,
} from "./exampleDraftList";
import type {
  TrueFalseSentenceExampleDraft,
  TrueFalseSentenceQuestionDraft,
} from "./types";

type TrueFalseSentenceSectionProps = {
  showSentenceFields: boolean;
  examples: TrueFalseSentenceExampleDraft[];
  setExamples: Dispatch<SetStateAction<TrueFalseSentenceExampleDraft[]>>;
  questions: TrueFalseSentenceQuestionDraft[];
  setQuestions: Dispatch<SetStateAction<TrueFalseSentenceQuestionDraft[]>>;
};

export function TrueFalseSentenceSection({
  showSentenceFields,
  examples,
  setExamples,
  questions,
  setQuestions,
}: TrueFalseSentenceSectionProps) {
  const actionButtonClass =
    "admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50";

  const appendExample = () => {
    setExamples((prev) => [...prev, createDefaultTrueFalseSentenceExample()]);
  };

  const updateExampleAt = (
    exampleIndex: number,
    updater: (
      draft: TrueFalseSentenceExampleDraft,
    ) => TrueFalseSentenceExampleDraft,
  ) => {
    setExamples((prev) => updateDraftAtIndex(prev, exampleIndex, updater));
  };

  const resetExampleAt = (exampleIndex: number) => {
    setExamples((prev) =>
      resetDraftAtIndex(
        prev,
        exampleIndex,
        createDefaultTrueFalseSentenceExample,
      ),
    );
  };

  const removeExampleAt = (exampleIndex: number) => {
    setExamples((prev) => removeDraftAtIndex(prev, exampleIndex));
  };

  return (
    <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
      <div className="space-y-2 rounded-md border border-border/50 bg-background p-2">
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

        {examples.map((example, exampleIndex) => (
          <div
            key={`tf-sentence-example-${exampleIndex}`}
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
                  disabled={examples.length === 1}
                  onClick={() => {
                    removeExampleAt(exampleIndex);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>

            {showSentenceFields ? (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                <label className="space-y-1 text-xs text-muted-foreground">
                  Sentence ZH
                  <input
                    value={example.sentenceZh}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateExampleAt(exampleIndex, (prev) => ({
                        ...prev,
                        sentenceZh: value,
                        sentencePinyin: autofillPinyinFromZh(
                          value,
                          prev.sentencePinyin,
                        ),
                      }));
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Sentence EN
                  <input
                    value={example.sentenceEn}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateExampleAt(exampleIndex, (prev) => ({
                        ...prev,
                        sentenceEn: value,
                      }));
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Sentence Pinyin
                  <input
                    value={example.sentencePinyin}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateExampleAt(exampleIndex, (prev) => ({
                        ...prev,
                        sentencePinyin: value,
                      }));
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-6">
              <label className="space-y-1 text-xs text-muted-foreground">
                Question ZH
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
                Question EN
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
                Question Pinyin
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
                Order
                <input
                  value={example.order}
                  type="number"
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      order: Number.isFinite(value) ? value : prev.order,
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Answer
                <select
                  value={example.answer ? "true" : "false"}
                  onChange={(event) => {
                    const value = event.target.value === "true";
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      answer: value,
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="true">True</option>
                  <option value="false">False</option>
                </select>
              </label>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Questions</p>
        <button
          type="button"
          className={actionButtonClass}
          onClick={() => {
            setQuestions((prev) => [
              ...prev,
              createDefaultTrueFalseSentenceQuestion(prev.length),
            ]);
          }}
        >
          Add Question
        </button>
      </div>

      {questions.map((question, questionIndex) => (
        <div
          key={`tf-sentence-question-${questionIndex}`}
          className="space-y-2 rounded-md border border-border/50 bg-background p-2"
        >
          <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
            Question {questionIndex + 1}
          </span>

          {showSentenceFields ? (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
              <label className="space-y-1 text-xs text-muted-foreground">
                Sentence ZH
                <input
                  value={question.sentenceZh}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestions((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? {
                              ...entry,
                              sentenceZh: value,
                              sentencePinyin: autofillPinyinFromZh(
                                value,
                                entry.sentencePinyin,
                              ),
                            }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Sentence EN
                <input
                  value={question.sentenceEn}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestions((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, sentenceEn: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Sentence Pinyin
                <input
                  value={question.sentencePinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestions((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, sentencePinyin: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-6">
            <label className="space-y-1 text-xs text-muted-foreground">
              Question ZH
              <input
                value={question.zh}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestions((prev) =>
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
                  setQuestions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex ? { ...entry, en: value } : entry,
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
                  setQuestions((prev) =>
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
              Order
              <input
                value={question.order}
                type="number"
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setQuestions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex
                        ? {
                            ...entry,
                            order: Number.isFinite(value) ? value : entry.order,
                          }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Answer
              <select
                value={question.answer ? "true" : "false"}
                onChange={(event) => {
                  const value = event.target.value === "true";
                  setQuestions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex
                        ? { ...entry, answer: value }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="true">True</option>
                <option value="false">False</option>
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                className="admin-button h-10 w-full"
                disabled={questions.length === 1}
                onClick={() => {
                  setQuestions((prev) =>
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
  );
}
