import type { Dispatch, SetStateAction } from "react";
import {
  autofillPinyinFromZh,
  createDefaultPictureChoiceExample,
  createDefaultPicture,
  createDefaultPictureChoiceQuestion,
} from "./helpers";
import {
  removeDraftAtIndex,
  resetDraftAtIndex,
  updateDraftAtIndex,
} from "./exampleDraftList";
import { BulkImageUploadField } from "./BulkImageUploadField";
import { ImageUrlUploadField } from "./ImageUrlUploadField";
import type {
  PictureChoiceExampleDraft,
  PictureChoiceQuestionDraft,
  PictureDraft,
} from "./types";

type PictureChoiceSectionProps = {
  accessToken: string;
  pictures: PictureDraft[];
  setPictures: Dispatch<SetStateAction<PictureDraft[]>>;
  pictureChoiceQuestions: PictureChoiceQuestionDraft[];
  setPictureChoiceQuestions: Dispatch<
    SetStateAction<PictureChoiceQuestionDraft[]>
  >;
  pictureChoiceExamples: PictureChoiceExampleDraft[];
  setPictureChoiceExamples: Dispatch<
    SetStateAction<PictureChoiceExampleDraft[]>
  >;
};

export function PictureChoiceSection({
  accessToken,
  pictures,
  setPictures,
  pictureChoiceQuestions,
  setPictureChoiceQuestions,
  pictureChoiceExamples,
  setPictureChoiceExamples,
}: PictureChoiceSectionProps) {
  const actionButtonClass =
    "admin-button border border-blue-500/70 text-blue-700 hover:bg-blue-50";

  const appendExample = () => {
    setPictureChoiceExamples((prev) => [
      ...prev,
      createDefaultPictureChoiceExample(),
    ]);
  };

  const updateExampleAt = (
    exampleIndex: number,
    updater: (draft: PictureChoiceExampleDraft) => PictureChoiceExampleDraft,
  ) => {
    setPictureChoiceExamples((prev) =>
      updateDraftAtIndex(prev, exampleIndex, updater),
    );
  };

  const resetExampleAt = (exampleIndex: number) => {
    setPictureChoiceExamples((prev) =>
      resetDraftAtIndex(prev, exampleIndex, createDefaultPictureChoiceExample),
    );
  };

  const removeExampleAt = (exampleIndex: number) => {
    setPictureChoiceExamples((prev) => removeDraftAtIndex(prev, exampleIndex));
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Pictures</p>
          <button
            type="button"
            className={actionButtonClass}
            onClick={() => {
              setPictures((prev) => [
                ...prev,
                createDefaultPicture(prev.length),
              ]);
            }}
          >
            Add Picture
          </button>
        </div>

        <p className="text-xs text-muted-foreground">
          Picture URLs are optional. You can save now and upload/update pictures
          later.
        </p>

        <BulkImageUploadField
          label="Bulk Upload Pictures"
          accessToken={accessToken}
          onUploaded={(urls) => {
            setPictures((prev) => {
              const remaining = [...urls];
              const nextPictures = prev.map((entry) => {
                if (remaining.length === 0 || entry.url.trim()) {
                  return entry;
                }

                const nextUrl = remaining.shift() ?? "";
                return {
                  ...entry,
                  url: nextUrl,
                };
              });

              while (remaining.length > 0) {
                const nextUrl = remaining.shift() ?? "";
                nextPictures.push({
                  ...createDefaultPicture(nextPictures.length),
                  url: nextUrl,
                });
              }

              return nextPictures;
            });
          }}
        />

        {pictures.map((picture, pictureIndex) => (
          <div
            key={`picture-${pictureIndex}`}
            className="grid grid-cols-1 gap-2 rounded-md border border-border/50 bg-background p-2 lg:grid-cols-[120px_minmax(0,1fr)_auto]"
          >
            <label className="space-y-1 text-xs text-muted-foreground">
              Picture Order
              <input
                value={picture.order}
                onChange={(event) => {
                  const value = event.target.value.toUpperCase();
                  setPictures((prev) =>
                    prev.map((entry, index) =>
                      index === pictureIndex
                        ? { ...entry, order: value }
                        : entry,
                    ),
                  );
                }}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>

            <ImageUrlUploadField
              label="Picture URL"
              value={picture.url}
              accessToken={accessToken}
              onChange={(value) => {
                setPictures((prev) =>
                  prev.map((entry, index) =>
                    index === pictureIndex ? { ...entry, url: value } : entry,
                  ),
                );
              }}
            />

            <div className="flex items-end">
              <button
                type="button"
                className="admin-button h-10 w-full"
                disabled={pictures.length <= 2}
                onClick={() => {
                  setPictures((prev) =>
                    prev.filter((_, index) => index !== pictureIndex),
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
              setPictureChoiceQuestions((prev) => [
                ...prev,
                createDefaultPictureChoiceQuestion(prev.length),
              ]);
            }}
          >
            Add Question
          </button>
        </div>

        {pictureChoiceQuestions.map((question, questionIndex) => (
          <div
            key={`picture-question-${questionIndex}`}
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
                    setPictureChoiceQuestions((prev) =>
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
                    setPictureChoiceQuestions((prev) =>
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
                    setPictureChoiceQuestions((prev) =>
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
                    setPictureChoiceQuestions((prev) =>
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
                  disabled={pictureChoiceQuestions.length === 1}
                  onClick={() => {
                    setPictureChoiceQuestions((prev) =>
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

        {pictureChoiceExamples.map((example, exampleIndex) => (
          <div
            key={`picture-choice-example-${exampleIndex}`}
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
                  disabled={pictureChoiceExamples.length === 1}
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
