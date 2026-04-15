import type { Dispatch, SetStateAction } from "react";
import {
  createDefaultPictureToSentenceExample,
  createDefaultPictureToSentenceQuestion,
  toTonePinyin,
} from "./helpers";
import {
  removeDraftAtIndex,
  resetDraftAtIndex,
  updateDraftAtIndex,
} from "./exampleDraftList";
import { BulkImageUploadField } from "./BulkImageUploadField";
import { ImageUrlUploadField } from "./ImageUrlUploadField";
import type {
  PictureDraft,
  PictureToSentenceExampleDraft,
  PictureToSentenceQuestionDraft,
} from "./types";

type PictureToSentenceSectionProps = {
  accessToken: string;
  pictures: PictureDraft[];
  setPictures: Dispatch<SetStateAction<PictureDraft[]>>;
  questions: PictureToSentenceQuestionDraft[];
  setQuestions: Dispatch<SetStateAction<PictureToSentenceQuestionDraft[]>>;
  examples: PictureToSentenceExampleDraft[];
  setExamples: Dispatch<SetStateAction<PictureToSentenceExampleDraft[]>>;
};

export function PictureToSentenceSection({
  accessToken,
  pictures,
  setPictures,
  questions,
  setQuestions,
  examples,
  setExamples,
}: PictureToSentenceSectionProps) {
  // Retained for call-site compatibility while payload transitions away from shared picture banks.
  void pictures;
  void setPictures;

  const actionButtonClass =
    "admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50";

  const setQuestionAt = (
    questionIndex: number,
    updater: (
      draft: PictureToSentenceQuestionDraft,
    ) => PictureToSentenceQuestionDraft,
  ) => {
    setQuestions((prev) => updateDraftAtIndex(prev, questionIndex, updater));
  };

  const setExampleAt = (
    exampleIndex: number,
    updater: (
      draft: PictureToSentenceExampleDraft,
    ) => PictureToSentenceExampleDraft,
  ) => {
    setExamples((prev) => updateDraftAtIndex(prev, exampleIndex, updater));
  };

  const applyQuestionBatchPictures = (urls: string[]) => {
    setQuestions((prev) => {
      const remaining = [...urls];
      const nextQuestions = prev.map((entry) => {
        if (remaining.length === 0 || entry.picture.trim()) {
          return entry;
        }

        const picture = remaining.shift() ?? "";
        return {
          ...entry,
          picture,
        };
      });

      while (remaining.length > 0) {
        const picture = remaining.shift() ?? "";
        nextQuestions.push({
          ...createDefaultPictureToSentenceQuestion(nextQuestions.length),
          picture,
        });
      }

      return nextQuestions;
    });
  };

  const applyExampleBatchPictures = (urls: string[]) => {
    setExamples((prev) => {
      const remaining = [...urls];
      const nextExamples = prev.map((entry) => {
        if (remaining.length === 0 || entry.picture.trim()) {
          return entry;
        }

        const picture = remaining.shift() ?? "";
        return {
          ...entry,
          picture,
        };
      });

      while (remaining.length > 0) {
        const picture = remaining.shift() ?? "";
        nextExamples.push({
          ...createDefaultPictureToSentenceExample(),
          picture,
        });
      }

      return nextExamples;
    });
  };

  const renderEntry = (args: {
    entry: PictureToSentenceQuestionDraft;
    index: number;
    isExample: boolean;
  }) => {
    const { entry, index, isExample } = args;
    const setEntryAt = isExample ? setExampleAt : setQuestionAt;

    return (
      <div
        key={`${isExample ? "picture-to-sentence-example" : "picture-to-sentence-question"}-${index}`}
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
                  setExamples((prev) =>
                    resetDraftAtIndex(
                      prev,
                      index,
                      createDefaultPictureToSentenceExample,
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
                  setExamples((prev) => removeDraftAtIndex(prev, index));
                }}
              >
                Remove
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="admin-button h-8 px-2"
              disabled={questions.length === 1}
              onClick={() => {
                setQuestions((prev) =>
                  prev.filter((_, questionIndex) => questionIndex !== index),
                );
              }}
            >
              Remove Question
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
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
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>

          <ImageUrlUploadField
            label={isExample ? "Example Photo" : "Question Photo"}
            value={entry.picture}
            accessToken={accessToken}
            onChange={(value) => {
              setEntryAt(index, (prev) => ({
                ...prev,
                picture: value,
              }));
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-3">
          <label className="space-y-1 text-xs text-muted-foreground">
            Word (ZH)
            <input
              value={entry.word.zh}
              onChange={(event) => {
                const value = event.target.value;
                setEntryAt(index, (prev) => ({
                  ...prev,
                  word: {
                    ...prev.word,
                    zh: value,
                    pinyin: toTonePinyin(value),
                  },
                }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>

          <label className="space-y-1 text-xs text-muted-foreground">
            Word (EN)
            <input
              value={entry.word.en}
              onChange={(event) => {
                const value = event.target.value;
                setEntryAt(index, (prev) => ({
                  ...prev,
                  word: {
                    ...prev.word,
                    en: value,
                  },
                }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>

          <label className="space-y-1 text-xs text-muted-foreground">
            Word Pinyin
            <input
              value={entry.word.pinyin}
              onChange={(event) => {
                const value = event.target.value;
                setEntryAt(index, (prev) => ({
                  ...prev,
                  word: {
                    ...prev.word,
                    pinyin: value,
                  },
                }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 md:grid-cols-2 xl:grid-cols-3">
          <label className="space-y-1 text-xs text-muted-foreground">
            Answer Sentence (ZH)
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
            Answer Sentence (EN)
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
            Answer Sentence Pinyin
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
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Questions</p>
          <button
            type="button"
            className={actionButtonClass}
            onClick={() => {
              setQuestions((prev) => [
                ...prev,
                createDefaultPictureToSentenceQuestion(prev.length),
              ]);
            }}
          >
            Add Question
          </button>
        </div>

        <BulkImageUploadField
          label="Batch Upload Question Photos"
          accessToken={accessToken}
          onUploaded={applyQuestionBatchPictures}
        />

        {questions.map((entry, index) =>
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
            className={actionButtonClass}
            onClick={() => {
              setExamples((prev) => [
                ...prev,
                createDefaultPictureToSentenceExample(),
              ]);
            }}
          >
            Add Example
          </button>
        </div>

        <p className="text-xs text-muted-foreground">
          Examples are shown in learner UI before questions.
        </p>

        <BulkImageUploadField
          label="Batch Upload Example Photos"
          accessToken={accessToken}
          onUploaded={applyExampleBatchPictures}
        />

        {examples.map((entry, index) =>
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
