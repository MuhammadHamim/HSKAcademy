import type { Dispatch, SetStateAction } from "react";
import {
  createDefaultTrueFalsePictureExample,
  createDefaultTrueFalsePictureQuestion,
} from "./helpers";
import { BulkImageUploadField } from "./BulkImageUploadField";
import { ImageUrlUploadField } from "./ImageUrlUploadField";
import type {
  TrueFalsePictureExampleDraft,
  TrueFalsePictureQuestionDraft,
} from "./types";

type TrueFalsePictureSectionProps = {
  accessToken: string;
  example: TrueFalsePictureExampleDraft;
  setExample: Dispatch<SetStateAction<TrueFalsePictureExampleDraft>>;
  questions: TrueFalsePictureQuestionDraft[];
  setQuestions: Dispatch<SetStateAction<TrueFalsePictureQuestionDraft[]>>;
};

export function TrueFalsePictureSection({
  accessToken,
  example,
  setExample,
  questions,
  setQuestions,
}: TrueFalsePictureSectionProps) {
  return (
    <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
      <div className="space-y-2 rounded-md border border-border/50 bg-background p-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">Example</p>
          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setExample(createDefaultTrueFalsePictureExample());
            }}
          >
            Reset Example
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-5">
          <label className="space-y-1 text-xs text-muted-foreground">
            Question ZH
            <input
              value={example.zh}
              onChange={(event) => {
                const value = event.target.value;
                setExample((prev) => ({ ...prev, zh: value }));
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
                setExample((prev) => ({ ...prev, en: value }));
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
                setExample((prev) => ({ ...prev, pinyin: value }));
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
                setExample((prev) => ({ ...prev, answer: value }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            >
              <option value="true">True</option>
              <option value="false">False</option>
            </select>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Order
            <input
              value={example.order}
              type="number"
              onChange={(event) => {
                const value = Number(event.target.value);
                setExample((prev) => ({
                  ...prev,
                  order: Number.isFinite(value) ? value : prev.order,
                }));
              }}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </label>
        </div>

        <ImageUrlUploadField
          label="Picture URL"
          value={example.picture}
          accessToken={accessToken}
          onChange={(value) => {
            setExample((prev) => ({ ...prev, picture: value }));
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Questions</p>
        <button
          type="button"
          className="admin-button"
          onClick={() => {
            setQuestions((prev) => [
              ...prev,
              createDefaultTrueFalsePictureQuestion(prev.length),
            ]);
          }}
        >
          Add Question
        </button>
      </div>

      <BulkImageUploadField
        label="Bulk Upload Question Pictures"
        accessToken={accessToken}
        onUploaded={(urls) => {
          setQuestions((prev) => {
            const remaining = [...urls];
            const nextQuestions = prev.map((entry) => {
              if (remaining.length === 0 || entry.picture.trim()) {
                return entry;
              }

              const nextUrl = remaining.shift() ?? "";
              return {
                ...entry,
                picture: nextUrl,
              };
            });

            while (remaining.length > 0) {
              const nextUrl = remaining.shift() ?? "";
              nextQuestions.push({
                ...createDefaultTrueFalsePictureQuestion(nextQuestions.length),
                picture: nextUrl,
              });
            }

            return nextQuestions;
          });
        }}
      />

      {questions.map((question, questionIndex) => (
        <div
          key={`tf-picture-question-${questionIndex}`}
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
                  setQuestions((prev) =>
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

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[140px_minmax(0,1fr)]">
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

            <ImageUrlUploadField
              label="Picture URL"
              value={question.picture}
              accessToken={accessToken}
              onChange={(value) => {
                setQuestions((prev) =>
                  prev.map((entry, index) =>
                    index === questionIndex
                      ? { ...entry, picture: value }
                      : entry,
                  ),
                );
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
