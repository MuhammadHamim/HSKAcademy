import type { Dispatch, SetStateAction } from "react";
import { createDefaultTrueFalseSentenceQuestion } from "./helpers";
import type { TrueFalseSentenceQuestionDraft } from "./types";

type TrueFalseSentenceSectionProps = {
  showSentenceFields: boolean;
  questions: TrueFalseSentenceQuestionDraft[];
  setQuestions: Dispatch<SetStateAction<TrueFalseSentenceQuestionDraft[]>>;
};

export function TrueFalseSentenceSection({
  showSentenceFields,
  questions,
  setQuestions,
}: TrueFalseSentenceSectionProps) {
  return (
    <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Questions</p>
        <button
          type="button"
          className="admin-button"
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
                          ? { ...entry, sentenceZh: value }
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
