import type { Dispatch, SetStateAction } from "react";
import {
  createDefaultCanonicalOption,
  createDefaultQuestionWithOptions,
} from "./helpers";
import type { QuestionWithOptionsDraft } from "./types";

type QuestionOptionsSectionProps = {
  questionsWithOptions: QuestionWithOptionsDraft[];
  setQuestionsWithOptions: Dispatch<SetStateAction<QuestionWithOptionsDraft[]>>;
  includePassageFields: boolean;
};

export function QuestionOptionsSection({
  questionsWithOptions,
  setQuestionsWithOptions,
  includePassageFields,
}: QuestionOptionsSectionProps) {
  return (
    <div className="space-y-3">
      {questionsWithOptions.map((question, questionIndex) => (
        <div
          key={`question-${questionIndex}`}
          className="space-y-3 rounded-md border border-border/50 bg-background/70 p-3"
        >
          <div className="flex items-center justify-between gap-2">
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
            {!includePassageFields ? (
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
