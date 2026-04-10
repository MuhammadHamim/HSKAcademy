import type { Dispatch, SetStateAction } from "react";
import {
  autofillPinyinFromZh,
  createDefaultRearrangeQuestion,
  createDefaultRearrangeWord,
} from "./helpers";
import type { RearrangeQuestionDraft } from "./types";

type RearrangeSectionProps = {
  rearrangeQuestions: RearrangeQuestionDraft[];
  setRearrangeQuestions: Dispatch<SetStateAction<RearrangeQuestionDraft[]>>;
};

export function RearrangeSection({
  rearrangeQuestions,
  setRearrangeQuestions,
}: RearrangeSectionProps) {
  return (
    <div className="space-y-3 rounded-md border border-border/50 bg-background/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Questions</p>
        <button
          type="button"
          className="admin-button"
          onClick={() => {
            setRearrangeQuestions((prev) => [
              ...prev,
              createDefaultRearrangeQuestion(prev.length),
            ]);
          }}
        >
          Add Question
        </button>
      </div>

      {rearrangeQuestions.map((question, questionIndex) => (
        <div
          key={`rearrange-question-${questionIndex}`}
          className="space-y-2 rounded-md border border-border/50 bg-background p-2"
        >
          <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
            Question {questionIndex + 1}
          </span>

          <div className="flex flex-wrap items-end justify-between gap-2">
            <label className="space-y-1 text-xs text-muted-foreground">
              Question Order
              <input
                value={question.order}
                type="number"
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setRearrangeQuestions((prev) =>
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
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground sm:w-28"
              />
            </label>
            <button
              type="button"
              className="admin-button h-8 w-full px-2 sm:w-auto"
              disabled={rearrangeQuestions.length === 1}
              onClick={() => {
                setRearrangeQuestions((prev) =>
                  prev.filter((_, index) => index !== questionIndex),
                );
              }}
            >
              Remove Question
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-3">
            <label className="space-y-1 text-xs text-muted-foreground">
              Correct Sentence (ZH)
              <input
                value={question.sentenceZh}
                onChange={(event) => {
                  const value = event.target.value;
                  setRearrangeQuestions((prev) =>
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
              Meaning (EN)
              <input
                value={question.sentenceEn}
                onChange={(event) => {
                  const value = event.target.value;
                  setRearrangeQuestions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex
                        ? {
                            ...entry,
                            sentenceEn: value,
                          }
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
                  setRearrangeQuestions((prev) =>
                    prev.map((entry, index) =>
                      index === questionIndex
                        ? {
                            ...entry,
                            sentencePinyin: value,
                          }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
          </div>

          <div className="space-y-2">
            {question.words.map((word, wordIndex) => (
              <div
                key={`rearrange-word-${questionIndex}-${wordIndex}`}
                className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5"
              >
                <label className="space-y-1 text-xs text-muted-foreground">
                  Word Order
                  <input
                    value={word.order}
                    type="number"
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setRearrangeQuestions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            words: entry.words.map((item, wIndex) =>
                              wIndex === wordIndex
                                ? {
                                    ...item,
                                    order: Number.isFinite(value)
                                      ? value
                                      : item.order,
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
                  Word ZH
                  <input
                    value={word.zh}
                    onChange={(event) => {
                      const value = event.target.value;
                      setRearrangeQuestions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            words: entry.words.map((item, wIndex) =>
                              wIndex === wordIndex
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
                  Word EN
                  <input
                    value={word.en}
                    onChange={(event) => {
                      const value = event.target.value;
                      setRearrangeQuestions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            words: entry.words.map((item, wIndex) =>
                              wIndex === wordIndex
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
                  Word Pinyin
                  <input
                    value={word.pinyin}
                    onChange={(event) => {
                      const value = event.target.value;
                      setRearrangeQuestions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            words: entry.words.map((item, wIndex) =>
                              wIndex === wordIndex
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
                    disabled={question.words.length <= 2}
                    onClick={() => {
                      setRearrangeQuestions((prev) =>
                        prev.map((entry, qIndex) => {
                          if (qIndex !== questionIndex) return entry;
                          return {
                            ...entry,
                            words: entry.words.filter(
                              (_, index) => index !== wordIndex,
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
                setRearrangeQuestions((prev) =>
                  prev.map((entry, qIndex) => {
                    if (qIndex !== questionIndex) return entry;
                    return {
                      ...entry,
                      words: [
                        ...entry.words,
                        createDefaultRearrangeWord(entry.words.length),
                      ],
                    };
                  }),
                );
              }}
            >
              Add Word
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
