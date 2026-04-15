import type { Dispatch, SetStateAction } from "react";
import {
  autofillPinyinFromZh,
  createDefaultCanonicalOption,
  createDefaultChooseRightAnswersPassage,
  createDefaultChooseRightAnswersPassageExample,
  createDefaultChooseRightAnswersSubQuestion,
} from "./helpers";
import {
  removeDraftAtIndex,
  resetDraftAtIndex,
  updateDraftAtIndex,
} from "./exampleDraftList";
import type {
  ChooseRightAnswersPassageDraft,
  ChooseRightAnswersPassageExampleDraft,
} from "./types";

type ChooseRightAnswersPassageSectionProps = {
  passages: ChooseRightAnswersPassageDraft[];
  setPassages: Dispatch<SetStateAction<ChooseRightAnswersPassageDraft[]>>;
  examples: ChooseRightAnswersPassageExampleDraft[];
  setExamples: Dispatch<
    SetStateAction<ChooseRightAnswersPassageExampleDraft[]>
  >;
};

type PassageMutator = (
  updater: (
    draft: ChooseRightAnswersPassageDraft,
  ) => ChooseRightAnswersPassageDraft,
) => void;

function renderPassageEditor(args: {
  title: string;
  passage: ChooseRightAnswersPassageDraft;
  onChangePassage: PassageMutator;
  onRemovePassage: () => void;
  canRemovePassage: boolean;
}) {
  const { title, passage, onChangePassage, onRemovePassage, canRemovePassage } =
    args;

  return (
    <div className="space-y-3 rounded-md border border-border/50 bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
          {title}
        </span>
        <button
          type="button"
          className="admin-button h-8 px-2"
          disabled={!canRemovePassage}
          onClick={onRemovePassage}
        >
          Remove
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
        <label className="space-y-1 text-xs text-muted-foreground">
          Passage Order
          <input
            type="number"
            min={0}
            value={passage.order}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              onChangePassage((prev) => ({
                ...prev,
                order: Number.isFinite(parsed)
                  ? Math.trunc(parsed)
                  : prev.order,
              }));
            }}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground md:col-span-2 xl:col-span-3">
          Passage ZH
          <textarea
            rows={2}
            value={passage.passageZh}
            onChange={(event) => {
              const value = event.target.value;
              onChangePassage((prev) => ({
                ...prev,
                passageZh: value,
                passagePinyin: autofillPinyinFromZh(value, prev.passagePinyin),
              }));
            }}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground xl:col-span-2">
          Passage EN
          <textarea
            rows={2}
            value={passage.passageEn}
            onChange={(event) => {
              const value = event.target.value;
              onChangePassage((prev) => ({
                ...prev,
                passageEn: value,
              }));
            }}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground xl:col-span-2">
          Passage Pinyin
          <textarea
            rows={2}
            value={passage.passagePinyin}
            onChange={(event) => {
              const value = event.target.value;
              onChangePassage((prev) => ({
                ...prev,
                passagePinyin: value,
              }));
            }}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-foreground">Sub Questions</p>
          <button
            type="button"
            className="admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50"
            onClick={() => {
              onChangePassage((prev) => ({
                ...prev,
                questions: [
                  ...prev.questions,
                  createDefaultChooseRightAnswersSubQuestion(
                    prev.questions.length,
                  ),
                ],
              }));
            }}
          >
            Add Sub Question
          </button>
        </div>

        {passage.questions.map((question, questionIndex) => (
          <div
            key={`passage-question-${passage.order}-${questionIndex}`}
            className="space-y-2 rounded-md border border-border/50 bg-background/70 p-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
                Question {questionIndex + 1}
              </span>
              <button
                type="button"
                className="admin-button h-8 px-2"
                disabled={passage.questions.length === 1}
                onClick={() => {
                  onChangePassage((prev) => ({
                    ...prev,
                    questions: prev.questions.filter(
                      (_, index) => index !== questionIndex,
                    ),
                  }));
                }}
              >
                Remove
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1 text-xs text-muted-foreground">
                Question Order
                <input
                  type="number"
                  min={1}
                  value={question.order}
                  onChange={(event) => {
                    const parsed = Number(event.target.value);
                    onChangePassage((prev) => ({
                      ...prev,
                      questions: prev.questions.map((entry, index) =>
                        index === questionIndex
                          ? {
                              ...entry,
                              order: Number.isFinite(parsed)
                                ? Math.max(1, Math.trunc(parsed))
                                : entry.order,
                            }
                          : entry,
                      ),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Question ZH
                <input
                  value={question.zh}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChangePassage((prev) => ({
                      ...prev,
                      questions: prev.questions.map((entry, index) =>
                        index === questionIndex
                          ? {
                              ...entry,
                              zh: value,
                              questionPinyin: autofillPinyinFromZh(
                                value,
                                entry.questionPinyin,
                              ),
                            }
                          : entry,
                      ),
                    }));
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
                    onChangePassage((prev) => ({
                      ...prev,
                      questions: prev.questions.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, en: value }
                          : entry,
                      ),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Answer (A/B/C/D/E/F)
                <input
                  value={question.answer}
                  onChange={(event) => {
                    const value = event.target.value.toUpperCase();
                    onChangePassage((prev) => ({
                      ...prev,
                      questions: prev.questions.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, answer: value }
                          : entry,
                      ),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground md:col-span-2 xl:col-span-4">
                Question Pinyin
                <input
                  value={question.questionPinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChangePassage((prev) => ({
                      ...prev,
                      questions: prev.questions.map((entry, index) =>
                        index === questionIndex
                          ? { ...entry, questionPinyin: value }
                          : entry,
                      ),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>
            </div>

            <div className="space-y-2">
              {question.options.map((option, optionIndex) => (
                <div
                  key={`sub-question-option-${questionIndex}-${optionIndex}`}
                  className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5"
                >
                  <label className="space-y-1 text-xs text-muted-foreground">
                    Option Order
                    <input
                      value={option.order}
                      onChange={(event) => {
                        const value = event.target.value.toUpperCase();
                        onChangePassage((prev) => ({
                          ...prev,
                          questions: prev.questions.map((entry, qIndex) => {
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
                        onChangePassage((prev) => ({
                          ...prev,
                          questions: prev.questions.map((entry, qIndex) => {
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
                        onChangePassage((prev) => ({
                          ...prev,
                          questions: prev.questions.map((entry, qIndex) => {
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
                        onChangePassage((prev) => ({
                          ...prev,
                          questions: prev.questions.map((entry, qIndex) => {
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
                        }));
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
                        onChangePassage((prev) => ({
                          ...prev,
                          questions: prev.questions.map((entry, qIndex) => {
                            if (qIndex !== questionIndex) return entry;
                            return {
                              ...entry,
                              options: entry.options.filter(
                                (_, oIndex) => oIndex !== optionIndex,
                              ),
                            };
                          }),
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
                className="admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50"
                onClick={() => {
                  onChangePassage((prev) => ({
                    ...prev,
                    questions: prev.questions.map((entry, qIndex) => {
                      if (qIndex !== questionIndex) return entry;
                      return {
                        ...entry,
                        options: [
                          ...entry.options,
                          createDefaultCanonicalOption(entry.options.length),
                        ],
                      };
                    }),
                  }));
                }}
              >
                Add Option
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChooseRightAnswersPassageSection({
  passages,
  setPassages,
  examples,
  setExamples,
}: ChooseRightAnswersPassageSectionProps) {
  const actionButtonClass =
    "admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Passages</p>
        <button
          type="button"
          className={actionButtonClass}
          onClick={() => {
            setPassages((prev) => [
              ...prev,
              createDefaultChooseRightAnswersPassage(prev.length),
            ]);
          }}
        >
          Add Passage
        </button>
      </div>

      {passages.map((passage, passageIndex) =>
        renderPassageEditor({
          title: `Passage ${passageIndex + 1}`,
          passage,
          onChangePassage: (updater) => {
            setPassages((prev) =>
              updateDraftAtIndex(prev, passageIndex, updater),
            );
          },
          onRemovePassage: () => {
            setPassages((prev) => removeDraftAtIndex(prev, passageIndex));
          },
          canRemovePassage: passages.length > 1,
        }),
      )}

      <div className="space-y-3 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
            Examples
          </span>
          <button
            type="button"
            className={actionButtonClass}
            onClick={() => {
              setExamples((prev) => [
                ...prev,
                createDefaultChooseRightAnswersPassageExample(),
              ]);
            }}
          >
            Add Example
          </button>
        </div>

        {examples.map((example, exampleIndex) => (
          <div
            key={`choose-right-example-${exampleIndex}`}
            className="space-y-3"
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
                    setExamples((prev) =>
                      resetDraftAtIndex(
                        prev,
                        exampleIndex,
                        createDefaultChooseRightAnswersPassageExample,
                      ),
                    );
                  }}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="admin-button h-8 px-2"
                  disabled={examples.length === 1}
                  onClick={() => {
                    setExamples((prev) =>
                      removeDraftAtIndex(prev, exampleIndex),
                    );
                  }}
                >
                  Remove
                </button>
              </div>
            </div>

            {renderPassageEditor({
              title: `Example Passage ${exampleIndex + 1}`,
              passage: example,
              onChangePassage: (updater) => {
                setExamples((prev) =>
                  updateDraftAtIndex(prev, exampleIndex, updater),
                );
              },
              onRemovePassage: () => {
                setExamples((prev) => removeDraftAtIndex(prev, exampleIndex));
              },
              canRemovePassage: examples.length > 1,
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
