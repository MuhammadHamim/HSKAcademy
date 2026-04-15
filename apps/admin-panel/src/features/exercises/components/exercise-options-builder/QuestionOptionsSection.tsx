import type { Dispatch, SetStateAction } from "react";
import {
  autofillPinyinFromZh,
  createDefaultCanonicalOption,
  createDefaultQuestionWithOptionsExample,
  createDefaultQuestionWithOptions,
} from "./helpers";
import {
  removeDraftAtIndex,
  resetDraftAtIndex,
  updateDraftAtIndex,
} from "./exampleDraftList";
import type {
  QuestionWithOptionsDraft,
  QuestionWithOptionsExampleDraft,
} from "./types";

type QuestionOptionsSectionProps = {
  questionsWithOptions: QuestionWithOptionsDraft[];
  setQuestionsWithOptions: Dispatch<SetStateAction<QuestionWithOptionsDraft[]>>;
  questionOptionsExamples: QuestionWithOptionsExampleDraft[];
  setQuestionOptionsExamples: Dispatch<
    SetStateAction<QuestionWithOptionsExampleDraft[]>
  >;
  includePassageFields: boolean;
  useQuestionPinyinField: boolean;
};

export function QuestionOptionsSection({
  questionsWithOptions,
  setQuestionsWithOptions,
  questionOptionsExamples,
  setQuestionOptionsExamples,
  includePassageFields,
  useQuestionPinyinField,
}: QuestionOptionsSectionProps) {
  const actionButtonClass =
    "admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50";

  const appendExample = () => {
    setQuestionOptionsExamples((prev) => [
      ...prev,
      createDefaultQuestionWithOptionsExample(),
    ]);
  };

  const updateExampleAt = (
    exampleIndex: number,
    updater: (
      draft: QuestionWithOptionsExampleDraft,
    ) => QuestionWithOptionsExampleDraft,
  ) => {
    setQuestionOptionsExamples((prev) =>
      updateDraftAtIndex(prev, exampleIndex, updater),
    );
  };

  const resetExampleAt = (exampleIndex: number) => {
    setQuestionOptionsExamples((prev) =>
      resetDraftAtIndex(
        prev,
        exampleIndex,
        createDefaultQuestionWithOptionsExample,
      ),
    );
  };

  const removeExampleAt = (exampleIndex: number) => {
    setQuestionOptionsExamples((prev) =>
      removeDraftAtIndex(prev, exampleIndex),
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Questions</p>
        <button
          type="button"
          className={actionButtonClass}
          onClick={() => {
            setQuestionsWithOptions((prev) => [
              ...prev,
              createDefaultQuestionWithOptions(prev.length),
            ]);
          }}
        >
          Add Question
        </button>
      </div>

      {questionsWithOptions.map((question, questionIndex) => (
        <div
          key={`question-${questionIndex}`}
          className="space-y-3 rounded-md border border-border/50 bg-background/70 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
              Question {questionIndex + 1}
            </span>
            <button
              type="button"
              className="admin-button h-8 px-2"
              disabled={questionsWithOptions.length === 1}
              onClick={() => {
                setQuestionsWithOptions((prev) =>
                  prev.filter((_, index) => index !== questionIndex),
                );
              }}
            >
              Remove
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-1 text-xs text-muted-foreground">
              Question ZH
              <input
                value={question.zh}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionsWithOptions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex
                        ? {
                            ...entry,
                            zh: value,
                            pinyin: useQuestionPinyinField
                              ? entry.pinyin
                              : autofillPinyinFromZh(value, entry.pinyin),
                            questionPinyin: useQuestionPinyinField
                              ? autofillPinyinFromZh(
                                  value,
                                  entry.questionPinyin,
                                )
                              : entry.questionPinyin,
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
                  setQuestionsWithOptions((prev) =>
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
                value={
                  useQuestionPinyinField
                    ? question.questionPinyin
                    : question.pinyin
                }
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionsWithOptions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex
                        ? useQuestionPinyinField
                          ? { ...entry, questionPinyin: value }
                          : { ...entry, pinyin: value }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Answer (A/B/C/D/E/F)
              <input
                value={question.answer}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionsWithOptions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex
                        ? { ...entry, answer: value.toUpperCase() }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
          </div>

          {includePassageFields ? (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
              <label className="space-y-1 text-xs text-muted-foreground">
                Passage ZH
                <textarea
                  rows={2}
                  value={question.passageZh}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithOptions((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? {
                              ...entry,
                              passageZh: value,
                              passagePinyin: autofillPinyinFromZh(
                                value,
                                entry.passagePinyin,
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
                Passage EN
                <textarea
                  rows={2}
                  value={question.passageEn}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithOptions((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, passageEn: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Passage Pinyin
                <textarea
                  rows={2}
                  value={question.passagePinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithOptions((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, passagePinyin: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>
          ) : null}

          <div className="space-y-2">
            {question.options.map((option, optionIndex) => (
              <div
                key={`option-${questionIndex}-${optionIndex}`}
                className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5"
              >
                <label className="space-y-1 text-xs text-muted-foreground">
                  Option Order
                  <input
                    value={option.order}
                    onChange={(event) => {
                      const value = event.target.value.toUpperCase();
                      setQuestionsWithOptions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            options: entry.options.map((item, oIndex) =>
                              oIndex === optionIndex
                                ? { ...item, order: value }
                                : item,
                            ),
                          };
                        }),
                      );
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Option ZH
                  <input
                    value={option.zh}
                    onChange={(event) => {
                      const value = event.target.value;
                      setQuestionsWithOptions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            options: entry.options.map((item, oIndex) =>
                              oIndex === optionIndex
                                ? {
                                    ...item,
                                    zh: value,
                                    pinyin: autofillPinyinFromZh(
                                      value,
                                      item.pinyin,
                                    ),
                                  }
                                : item,
                            ),
                          };
                        }),
                      );
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Option EN
                  <input
                    value={option.en}
                    onChange={(event) => {
                      const value = event.target.value;
                      setQuestionsWithOptions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            options: entry.options.map((item, oIndex) =>
                              oIndex === optionIndex
                                ? { ...item, en: value }
                                : item,
                            ),
                          };
                        }),
                      );
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Option Pinyin
                  <input
                    value={option.pinyin}
                    onChange={(event) => {
                      const value = event.target.value;
                      setQuestionsWithOptions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            options: entry.options.map((item, oIndex) =>
                              oIndex === optionIndex
                                ? { ...item, pinyin: value }
                                : item,
                            ),
                          };
                        }),
                      );
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    className="admin-button h-10 w-full"
                    disabled={question.options.length === 1}
                    onClick={() => {
                      setQuestionsWithOptions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            options: entry.options.filter(
                              (_, oIndex) => oIndex !== optionIndex,
                            ),
                          };
                        }),
                      );
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              className={actionButtonClass}
              onClick={() => {
                setQuestionsWithOptions((prev) =>
                  prev.map((entry, qIndex) => {
                    if (qIndex !== questionIndex) return entry;
                    return {
                      ...entry,
                      options: [
                        ...entry.options,
                        createDefaultCanonicalOption(entry.options.length),
                      ],
                    };
                  }),
                );
              }}
            >
              Add Option
            </button>
          </div>
        </div>
      ))}

      <div className="space-y-3 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
            Examples
          </span>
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

        {questionOptionsExamples.map((example, exampleIndex) => (
          <div
            key={`question-options-example-${exampleIndex}`}
            className="space-y-3 rounded-md border border-border/50 bg-background p-3"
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
                  disabled={questionOptionsExamples.length === 1}
                  onClick={() => {
                    removeExampleAt(exampleIndex);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1 text-xs text-muted-foreground">
                Question ZH
                <input
                  value={example.zh}
                  onChange={(event) => {
                    const value = event.target.value;
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      zh: value,
                      pinyin: useQuestionPinyinField
                        ? prev.pinyin
                        : autofillPinyinFromZh(value, prev.pinyin),
                      questionPinyin: useQuestionPinyinField
                        ? autofillPinyinFromZh(value, prev.questionPinyin)
                        : prev.questionPinyin,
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
                  value={
                    useQuestionPinyinField
                      ? example.questionPinyin
                      : example.pinyin
                  }
                  onChange={(event) => {
                    const value = event.target.value;
                    updateExampleAt(exampleIndex, (prev) =>
                      useQuestionPinyinField
                        ? { ...prev, questionPinyin: value }
                        : { ...prev, pinyin: value },
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Answer (A/B/C/D/E/F)
                <input
                  value={example.answer}
                  onChange={(event) => {
                    const value = event.target.value;
                    updateExampleAt(exampleIndex, (prev) => ({
                      ...prev,
                      answer: value.toUpperCase(),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>

            {includePassageFields ? (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                <label className="space-y-1 text-xs text-muted-foreground">
                  Passage ZH
                  <textarea
                    rows={2}
                    value={example.passageZh}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateExampleAt(exampleIndex, (prev) => ({
                        ...prev,
                        passageZh: value,
                        passagePinyin: autofillPinyinFromZh(
                          value,
                          prev.passagePinyin,
                        ),
                      }));
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Passage EN
                  <textarea
                    rows={2}
                    value={example.passageEn}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateExampleAt(exampleIndex, (prev) => ({
                        ...prev,
                        passageEn: value,
                      }));
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Passage Pinyin
                  <textarea
                    rows={2}
                    value={example.passagePinyin}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateExampleAt(exampleIndex, (prev) => ({
                        ...prev,
                        passagePinyin: value,
                      }));
                    }}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                  />
                </label>
              </div>
            ) : null}

            <div className="space-y-2">
              {example.options.map((option, optionIndex) => (
                <div
                  key={`example-option-${exampleIndex}-${optionIndex}`}
                  className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5"
                >
                  <label className="space-y-1 text-xs text-muted-foreground">
                    Option Order
                    <input
                      value={option.order}
                      onChange={(event) => {
                        const value = event.target.value.toUpperCase();
                        updateExampleAt(exampleIndex, (prev) => ({
                          ...prev,
                          options: prev.options.map((item, index) =>
                            index === optionIndex
                              ? { ...item, order: value }
                              : item,
                          ),
                        }));
                      }}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-muted-foreground">
                    Option ZH
                    <input
                      value={option.zh}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateExampleAt(exampleIndex, (prev) => ({
                          ...prev,
                          options: prev.options.map((item, index) =>
                            index === optionIndex
                              ? {
                                  ...item,
                                  zh: value,
                                  pinyin: autofillPinyinFromZh(
                                    value,
                                    item.pinyin,
                                  ),
                                }
                              : item,
                          ),
                        }));
                      }}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-muted-foreground">
                    Option EN
                    <input
                      value={option.en}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateExampleAt(exampleIndex, (prev) => ({
                          ...prev,
                          options: prev.options.map((item, index) =>
                            index === optionIndex
                              ? { ...item, en: value }
                              : item,
                          ),
                        }));
                      }}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-muted-foreground">
                    Option Pinyin
                    <input
                      value={option.pinyin}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateExampleAt(exampleIndex, (prev) => ({
                          ...prev,
                          options: prev.options.map((item, index) =>
                            index === optionIndex
                              ? { ...item, pinyin: value }
                              : item,
                          ),
                        }));
                      }}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      className="admin-button h-10 w-full"
                      disabled={example.options.length === 1}
                      onClick={() => {
                        updateExampleAt(exampleIndex, (prev) => ({
                          ...prev,
                          options: prev.options.filter(
                            (_, index) => index !== optionIndex,
                          ),
                        }));
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                className={actionButtonClass}
                onClick={() => {
                  updateExampleAt(exampleIndex, (prev) => ({
                    ...prev,
                    options: [
                      ...prev.options,
                      createDefaultCanonicalOption(prev.options.length),
                    ],
                  }));
                }}
              >
                Add Example Option
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
