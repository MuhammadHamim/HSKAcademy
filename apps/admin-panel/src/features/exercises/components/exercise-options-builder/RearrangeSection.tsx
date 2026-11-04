import type { Dispatch, SetStateAction } from "react";
import type { ExerciseType } from "@repo/types";
import {
  createDefaultRearrangeExample,
  createDefaultRearrangeQuestion,
  createDefaultRearrangeWord,
  toOrderLetter,
  toTonePinyin,
} from "./helpers";
import {
  removeDraftAtIndex,
  resetDraftAtIndex,
  updateDraftAtIndex,
} from "./exampleDraftList";
import type { RearrangeExampleDraft, RearrangeQuestionDraft } from "./types";

function parseAnswerOrderInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z]/g, "");
}

function formatAnswerOrder(value: string): string {
  return value.toUpperCase();
}

function shuffleWords<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = shuffled[index];
    const replacement = shuffled[swapIndex];
    if (current === undefined || replacement === undefined) continue;
    shuffled[index] = replacement;
    shuffled[swapIndex] = current;
  }
  return shuffled;
}

function shuffleRearrangeWords(
  words: RearrangeQuestionDraft["words"],
  usesOrderAsAnswer: boolean,
  answerOrder: string,
): Pick<RearrangeQuestionDraft, "words" | "answerOrder"> {
  const shuffledWords = shuffleWords(words);
  const shuffledOrders = shuffleWords(words.map((word) => word.order));
  const orderByOriginalValue = new Map<string | number, string | number>();

  const nextWords = shuffledWords.map((word, index) => {
    const nextOrder = shuffledOrders[index] ?? word.order;
    orderByOriginalValue.set(word.order, nextOrder);
    return {
      ...word,
      order: nextOrder,
    };
  });

  const nextAnswerOrder = usesOrderAsAnswer
    ? answerOrder
        .split("")
        .map((label) => orderByOriginalValue.get(label) ?? label)
        .join("")
    : answerOrder;

  return {
    words: nextWords,
    answerOrder: nextAnswerOrder,
  };
}

type RearrangeSectionProps = {
  type: ExerciseType;
  rearrangeQuestions: RearrangeQuestionDraft[];
  setRearrangeQuestions: Dispatch<SetStateAction<RearrangeQuestionDraft[]>>;
  rearrangeExamples: RearrangeExampleDraft[];
  setRearrangeExamples: Dispatch<SetStateAction<RearrangeExampleDraft[]>>;
};

export function RearrangeSection({
  type,
  rearrangeQuestions,
  setRearrangeQuestions,
  rearrangeExamples,
  setRearrangeExamples,
}: RearrangeSectionProps) {
  const tokenLabel = type === "rearrange-sentences" ? "Sentence Part" : "Word";
  const usesOrderAsAnswer = type === "rearrange-sentences";

  const setQuestionAt = (
    questionIndex: number,
    updater: (draft: RearrangeQuestionDraft) => RearrangeQuestionDraft,
  ) => {
    setRearrangeQuestions((prev) =>
      updateDraftAtIndex(prev, questionIndex, updater),
    );
  };

  const setExampleAt = (
    exampleIndex: number,
    updater: (draft: RearrangeExampleDraft) => RearrangeExampleDraft,
  ) => {
    setRearrangeExamples((prev) =>
      updateDraftAtIndex(prev, exampleIndex, updater),
    );
  };

  const renderEntry = (args: {
    entry: RearrangeQuestionDraft;
    index: number;
    isExample: boolean;
  }) => {
    const { entry, index, isExample } = args;
    const setEntryAt = isExample ? setExampleAt : setQuestionAt;

    return (
      <div
        key={`${isExample ? "rearrange-example" : "rearrange-question"}-${index}`}
        className="space-y-2 rounded-md border border-border/50 bg-background p-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 text-xs font-semibold text-foreground">
            {isExample ? `Example ${index + 1}` : `Question ${index + 1}`}
          </span>

          {isExample ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="admin-button h-8 px-2"
                onClick={() => {
                  setRearrangeExamples((prev) =>
                    resetDraftAtIndex(prev, index, () =>
                      createDefaultRearrangeExample(type),
                    ),
                  );
                }}
              >
                Reset
              </button>
              <button
                type="button"
                className="admin-button h-8 px-2"
                disabled={rearrangeExamples.length === 1}
                onClick={() => {
                  setRearrangeExamples((prev) =>
                    removeDraftAtIndex(prev, index),
                  );
                }}
              >
                Remove
              </button>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="space-y-1 text-xs text-muted-foreground">
            {isExample ? "Example Order" : "Question Order"}
            <input
              value={entry.order}
              type="number"
              onChange={(event) => {
                const value = Number(event.target.value);
                setEntryAt(index, (prev) => ({
                  ...prev,
                  order: Number.isFinite(value) ? value : prev.order,
                }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground sm:w-28"
            />
          </label>

          {!isExample ? (
            <button
              type="button"
              className="admin-button h-8 w-full px-2 sm:w-auto"
              disabled={rearrangeQuestions.length === 1}
              onClick={() => {
                setRearrangeQuestions((prev) =>
                  prev.filter((_, questionIndex) => questionIndex !== index),
                );
              }}
            >
              Remove Question
            </button>
          ) : null}
          <button
            type="button"
            className="admin-button h-8 w-full px-2 sm:w-auto"
            disabled={entry.words.length < 2}
            onClick={() =>
              setEntryAt(index, (prev) => {
                const shuffled = shuffleRearrangeWords(
                  prev.words,
                  usesOrderAsAnswer,
                  prev.answerOrder,
                );

                return {
                  ...prev,
                  ...shuffled,
                };
              })
            }
          >
            Shuffle order
          </button>
        </div>

        {usesOrderAsAnswer ? (
          <label className="space-y-1 text-xs text-muted-foreground">
            Answer Sequence ({tokenLabel} labels in correct order)
            <input
              value={formatAnswerOrder(entry.answerOrder)}
              onChange={(event) => {
                setEntryAt(index, (prev) => ({
                  ...prev,
                  answerOrder: parseAnswerOrderInput(event.target.value),
                }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              placeholder="e.g. BAC"
            />
          </label>
        ) : (
          <div className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-3">
            <label className="space-y-1 text-xs text-muted-foreground">
              Correct Sentence (ZH)
              <input
                value={entry.sentenceZh}
                onChange={(event) => {
                  const value = event.target.value;
                  setEntryAt(index, (prev) => ({
                    ...prev,
                    sentenceZh: value,
                    sentencePinyin: toTonePinyin(value),
                  }));
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Correct Sentence (EN)
              <input
                value={entry.sentenceEn}
                onChange={(event) => {
                  const value = event.target.value;
                  setEntryAt(index, (prev) => ({
                    ...prev,
                    sentenceEn: value,
                  }));
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Correct Sentence Pinyin
              <input
                value={entry.sentencePinyin}
                onChange={(event) => {
                  const value = event.target.value;
                  setEntryAt(index, (prev) => ({
                    ...prev,
                    sentencePinyin: value,
                  }));
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
          </div>
        )}

        <div className="space-y-2">
          {entry.words.map((word, wordIndex) => (
            <div
              key={`${isExample ? "rearrange-example-word" : "rearrange-word"}-${index}-${wordIndex}`}
              className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-5"
            >
              <label className="space-y-1 text-xs text-muted-foreground">
                {tokenLabel} Order
                <input
                  value={String(word.order ?? "")}
                  type={usesOrderAsAnswer ? "text" : "number"}
                  onChange={(event) => {
                    const nextRaw = event.target.value;
                    setEntryAt(index, (prev) => ({
                      ...prev,
                      words: prev.words.map((item, currentWordIndex) =>
                        currentWordIndex === wordIndex
                          ? {
                              ...item,
                              order: usesOrderAsAnswer
                                ? nextRaw.toUpperCase().replace(/[^A-Z]/g, "")
                                : (() => {
                                    const value = Number(nextRaw);
                                    return Number.isFinite(value)
                                      ? value
                                      : item.order;
                                  })(),
                            }
                          : item,
                      ),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                {tokenLabel} ZH
                <input
                  value={word.zh}
                  onChange={(event) => {
                    const value = event.target.value;
                    setEntryAt(index, (prev) => ({
                      ...prev,
                      words: prev.words.map((item, currentWordIndex) =>
                        currentWordIndex === wordIndex
                          ? {
                              ...item,
                              zh: value,
                              pinyin: toTonePinyin(value),
                            }
                          : item,
                      ),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                {tokenLabel} EN
                <input
                  value={word.en}
                  onChange={(event) => {
                    const value = event.target.value;
                    setEntryAt(index, (prev) => ({
                      ...prev,
                      words: prev.words.map((item, currentWordIndex) =>
                        currentWordIndex === wordIndex
                          ? { ...item, en: value }
                          : item,
                      ),
                    }));
                  }}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </label>

              <label className="space-y-1 text-xs text-muted-foreground">
                {tokenLabel} Pinyin
                <input
                  value={word.pinyin}
                  onChange={(event) => {
                    const value = event.target.value;
                    setEntryAt(index, (prev) => ({
                      ...prev,
                      words: prev.words.map((item, currentWordIndex) =>
                        currentWordIndex === wordIndex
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
                  disabled={entry.words.length <= 2}
                  onClick={() => {
                    setEntryAt(index, (prev) => ({
                      ...prev,
                      words: prev.words.filter(
                        (_, currentWordIndex) => currentWordIndex !== wordIndex,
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
              setEntryAt(index, (prev) => ({
                ...prev,
                words: [
                  ...prev.words,
                  {
                    ...createDefaultRearrangeWord(prev.words.length),
                    order: usesOrderAsAnswer
                      ? toOrderLetter(prev.words.length)
                      : prev.words.length + 1,
                  },
                ],
              }));
            }}
          >
            Add {tokenLabel}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 rounded-md border border-border/50 bg-background/70 p-3">
      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Questions</p>
          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setRearrangeQuestions((prev) => [
                ...prev,
                createDefaultRearrangeQuestion(prev.length, type),
              ]);
            }}
          >
            Add Question
          </button>
        </div>

        {usesOrderAsAnswer ? (
          <p className="text-xs text-muted-foreground">
            Use {tokenLabel.toLowerCase()} order for display and set Answer
            Order to define the correct sequence.
          </p>
        ) : null}

        {rearrangeQuestions.map((entry, index) =>
          renderEntry({
            entry,
            index,
            isExample: false,
          }),
        )}
      </div>

      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Examples</p>
          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setRearrangeExamples((prev) => [
                ...prev,
                createDefaultRearrangeExample(type),
              ]);
            }}
          >
            Add Example
          </button>
        </div>

        <p className="text-xs text-muted-foreground">
          Examples are displayed in learner UI before questions.
        </p>

        {rearrangeExamples.map((entry, index) =>
          renderEntry({
            entry,
            index,
            isExample: true,
          }),
        )}
      </div>
    </div>
  );
}
