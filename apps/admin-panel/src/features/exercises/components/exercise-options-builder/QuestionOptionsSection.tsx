import type { Dispatch, SetStateAction } from "react";
import {
  createDefaultCanonicalOption,
  createDefaultQuestionWithOptionsExample,
  createDefaultQuestionWithOptions,
} from "./helpers";
import type {
  QuestionWithOptionsDraft,
  QuestionWithOptionsExampleDraft,
} from "./types";

type QuestionOptionsSectionProps = {
  questionsWithOptions: QuestionWithOptionsDraft[];
  setQuestionsWithOptions: Dispatch<SetStateAction<QuestionWithOptionsDraft[]>>;
  questionOptionsExample: QuestionWithOptionsExampleDraft;
  setQuestionOptionsExample: Dispatch<
    SetStateAction<QuestionWithOptionsExampleDraft>
  >;
  includePassageFields: boolean;
  useQuestionPinyinField: boolean;
};

export function QuestionOptionsSection({
  questionsWithOptions,
  setQuestionsWithOptions,
  questionOptionsExample,
  setQuestionOptionsExample,
  includePassageFields,
  useQuestionPinyinField,
}: QuestionOptionsSectionProps) {
  return (
    <div className="space-y-3">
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
                      index === questionIndex ? { ...entry, zh: value } : entry,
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
            {!useQuestionPinyinField ? (
              <label className="space-y-1 text-xs text-muted-foreground">
                Question Pinyin
                <input
                  value={question.pinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithOptions((prev) =>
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
            ) : (
              <label className="space-y-1 text-xs text-muted-foreground">
                Question Pinyin
                <input
                  value={question.questionPinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuestionsWithOptions((prev) =>
                      prev.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, questionPinyin: value }
                          : entry,
                      ),
                    );
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            )}
            <label className="space-y-1 text-xs text-muted-foreground">
              Answer (A/B/C)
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
                          ? { ...entry, passageZh: value }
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
                                ? { ...item, zh: value }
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
              className="admin-button"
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
            Example
          </span>
          <button
            type="button"
            className="admin-button h-8 px-2"
            onClick={() => {
              setQuestionOptionsExample(
                createDefaultQuestionWithOptionsExample(),
              );
            }}
          >
            Reset Example
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-xs text-muted-foreground">
            Question ZH
            <input
              value={questionOptionsExample.zh}
              onChange={(event) => {
                const value = event.target.value;
                setQuestionOptionsExample((prev) => ({ ...prev, zh: value }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Question EN
            <input
              value={questionOptionsExample.en}
              onChange={(event) => {
                const value = event.target.value;
                setQuestionOptionsExample((prev) => ({ ...prev, en: value }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>
          {!useQuestionPinyinField ? (
            <label className="space-y-1 text-xs text-muted-foreground">
              Question Pinyin
              <input
                value={questionOptionsExample.pinyin}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionOptionsExample((prev) => ({
                    ...prev,
                    pinyin: value,
                  }));
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
          ) : (
            <label className="space-y-1 text-xs text-muted-foreground">
              Question Pinyin
              <input
                value={questionOptionsExample.questionPinyin}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionOptionsExample((prev) => ({
                    ...prev,
                    questionPinyin: value,
                  }));
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
          )}
          <label className="space-y-1 text-xs text-muted-foreground">
            Answer (A/B/C)
            <input
              value={questionOptionsExample.answer}
              onChange={(event) => {
                const value = event.target.value;
                setQuestionOptionsExample((prev) => ({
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
                value={questionOptionsExample.passageZh}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionOptionsExample((prev) => ({
                    ...prev,
                    passageZh: value,
                  }));
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Passage EN
              <textarea
                rows={2}
                value={questionOptionsExample.passageEn}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionOptionsExample((prev) => ({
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
                value={questionOptionsExample.passagePinyin}
                onChange={(event) => {
                  const value = event.target.value;
                  setQuestionOptionsExample((prev) => ({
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
          {questionOptionsExample.options.map((option, optionIndex) => (
            <div
              key={`example-option-${optionIndex}`}
              className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5"
            >
              <label className="space-y-1 text-xs text-muted-foreground">
                Option Order
                <input
                  value={option.order}
                  onChange={(event) => {
                    const value = event.target.value.toUpperCase();
                    setQuestionOptionsExample((prev) => ({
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
                    setQuestionOptionsExample((prev) => ({
                      ...prev,
                      options: prev.options.map((item, index) =>
                        index === optionIndex ? { ...item, zh: value } : item,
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
                    setQuestionOptionsExample((prev) => ({
                      ...prev,
                      options: prev.options.map((item, index) =>
                        index === optionIndex ? { ...item, en: value } : item,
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
                    setQuestionOptionsExample((prev) => ({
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
                  disabled={questionOptionsExample.options.length === 1}
                  onClick={() => {
                    setQuestionOptionsExample((prev) => ({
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
            className="admin-button"
            onClick={() => {
              setQuestionOptionsExample((prev) => ({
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

      <button
        type="button"
        className="admin-button"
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
  );
}
