import { useEffect, useMemo, useState } from "react";
import {
  PRACTICE_EXAMPLE_THEME,
  PracticeHeader,
  InlineQuestionLabel,
  LocalizedTextStack,
  PracticeResultWatermark,
  combineClasses,
  getPracticePairTheme,
  resolveSecondaryLines,
} from "./shared";
import type {
  RearrangeWordsQuestion,
  RearrangeWordsToken,
} from "../exercise-renderers/rearrangeWords.shared";

export type RearrangeWordsVisibility = {
  showSentence: boolean;
  showPinyin: boolean;
  showEnglish: boolean;
  showAnswers: boolean;
};

export type RearrangeWordsSubmitResult = {
  isCorrect: boolean;
  answeredCount: number;
  correctCount: number;
  total: number;
  scorePercent: number;
  arrangedByQuestion: Record<string, string[]>;
  wrongQuestions: Array<{
    questionOrder: number;
    expectedSentence: string;
    yourSentence: string;
    expectedTokenOrder: string;
    yourTokenOrder: string;
  }>;
};

type RearrangeWordsPracticeProps = {
  exerciseId: string;
  title: string;
  subtitle?: string;
  questionNumberStart?: number;
  questions: RearrangeWordsQuestion[];
  exampleQuestion?: RearrangeWordsQuestion;
  visibility: RearrangeWordsVisibility;
  variant?: "words" | "sentences";
  onVisibilityChange: (patch: Partial<RearrangeWordsVisibility>) => void;
  onSubmitResult?: (result: RearrangeWordsSubmitResult) => void;
};

const EMPTY_ARRANGEMENTS: Record<string, string[]> = {};
const EMPTY_ORDER: string[] = [];

const SENTENCE_TOKEN_THEMES = [
  "border-emerald-400 bg-emerald-100/80 text-emerald-900 dark:border-emerald-400/70 dark:bg-emerald-500/20 dark:text-emerald-100",
  "border-sky-400 bg-sky-100/80 text-sky-900 dark:border-sky-400/70 dark:bg-sky-500/20 dark:text-sky-100",
  "border-violet-400 bg-violet-100/80 text-violet-900 dark:border-violet-400/70 dark:bg-violet-500/20 dark:text-violet-100",
  "border-amber-400 bg-amber-100/80 text-amber-900 dark:border-amber-400/70 dark:bg-amber-500/20 dark:text-amber-100",
  "border-rose-400 bg-rose-100/80 text-rose-900 dark:border-rose-400/70 dark:bg-rose-500/20 dark:text-rose-100",
  "border-teal-400 bg-teal-100/80 text-teal-900 dark:border-teal-400/70 dark:bg-teal-500/20 dark:text-teal-100",
];

function toShuffledIds(ids: string[]): string[] {
  const shuffled = ids.slice();

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const temp = shuffled[index];
    shuffled[index] = shuffled[swapIndex] as string;
    shuffled[swapIndex] = temp as string;
  }

  return shuffled;
}

function buildTokenTextById(
  tokens: RearrangeWordsToken[],
): Map<string, string> {
  const mapped = new Map<string, string>();

  tokens.forEach((token) => {
    mapped.set(token.id, token.textZh);
  });

  return mapped;
}

function hasSelectionWithin(element: HTMLElement): boolean {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return false;
  }

  return selection.getRangeAt(0).intersectsNode(element);
}

function buildSentenceFromIds(
  tokenTextById: Map<string, string>,
  orderedIds: string[],
): string {
  return orderedIds
    .map((tokenId) => tokenTextById.get(tokenId) ?? "")
    .filter((tokenText) => tokenText.length > 0)
    .join("");
}

function areTokenIdsEqual(expectedIds: string[], actualIds: string[]): boolean {
  return (
    expectedIds.length === actualIds.length &&
    expectedIds.every((tokenId, index) => tokenId === actualIds[index])
  );
}

function buildTokenOrderLabel(
  tokenTextById: Map<string, string>,
  orderedIds: string[],
): string {
  const sequence = orderedIds
    .map((tokenId) => tokenTextById.get(tokenId) ?? "")
    .filter((tokenText) => tokenText.length > 0)
    .join(" ");

  return sequence || "Not answered";
}

function buildTokenSequenceLabel(
  tokenById: Map<string, RearrangeWordsToken>,
  orderedIds: string[],
): string {
  const sequence = orderedIds
    .map((tokenId) => tokenById.get(tokenId))
    .filter((token): token is RearrangeWordsToken => Boolean(token))
    .map((token) => resolveTokenOrderLabel(token))
    .join("");

  return sequence || "-";
}

function resolveSentenceSecondaryLines(
  question: Pick<RearrangeWordsQuestion, "sentencePinyin" | "sentenceEnglish">,
  visibility: RearrangeWordsVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: question.sentencePinyin,
    english: question.sentenceEnglish,
  });
}

function resolveTokenSecondaryLines(
  token: RearrangeWordsToken,
  visibility: RearrangeWordsVisibility,
): string[] {
  return resolveSecondaryLines({
    showPinyin: visibility.showPinyin,
    showEnglish: visibility.showEnglish,
    pinyin: token.textPinyin,
    english: token.textEnglish,
  });
}

function renderSentenceEnglish(
  question: Pick<RearrangeWordsQuestion, "sentenceEnglish">,
  visibility: RearrangeWordsVisibility,
) {
  const sentenceEnglish = visibility.showEnglish
    ? question.sentenceEnglish?.trim()
    : undefined;

  if (!sentenceEnglish) {
    return null;
  }

  return (
    <p className="text-xs leading-snug text-stone-700 dark:text-stone-300">
      {sentenceEnglish}
    </p>
  );
}

function resolveSentenceTokenTheme(token: RearrangeWordsToken): string {
  const normalizedOrder =
    Number.isFinite(token.order) && token.order > 0
      ? Math.trunc(token.order)
      : 1;
  const themed =
    SENTENCE_TOKEN_THEMES[(normalizedOrder - 1) % SENTENCE_TOKEN_THEMES.length];

  return themed ?? SENTENCE_TOKEN_THEMES[0] ?? "";
}

function toOrderLetters(value: number): string {
  let normalized = Math.max(1, Math.trunc(value));
  let result = "";

  while (normalized > 0) {
    const offset = (normalized - 1) % 26;
    result = String.fromCharCode(65 + offset) + result;
    normalized = Math.floor((normalized - 1) / 26);
  }

  return result;
}

function resolveTokenOrderLabel(token: RearrangeWordsToken): string {
  const fromPayload = token.orderLabel?.trim().toUpperCase();
  if (fromPayload && /^[A-Z]+$/.test(fromPayload)) {
    return fromPayload;
  }

  return toOrderLetters(token.order);
}

function buildDefaultBankOrder(tokens: RearrangeWordsToken[]): string[] {
  return tokens
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((token) => token.id);
}

function renderTokenLocalizedTextStack(args: {
  token: RearrangeWordsToken;
  visibility: RearrangeWordsVisibility;
  tokenPrimaryClassName: string;
  showOrderLabel?: boolean;
}) {
  const {
    token,
    visibility,
    tokenPrimaryClassName,
    showOrderLabel = false,
  } = args;
  const [pinyinLine, englishLine] = resolveTokenSecondaryLines(
    token,
    visibility,
  );

  if (showOrderLabel) {
    return (
      <div className="inline-flex select-text items-start gap-1.5">
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-current/45 bg-white/70 px-1 text-[10px] font-semibold leading-none dark:bg-card/80">
          {resolveTokenOrderLabel(token)}
        </span>
        <LocalizedTextStack className="space-y-0">
          <LocalizedTextStack.Chinese className={tokenPrimaryClassName}>
            {token.textZh}
          </LocalizedTextStack.Chinese>
          <LocalizedTextStack.Pinyin>{pinyinLine}</LocalizedTextStack.Pinyin>
          <LocalizedTextStack.English visible={visibility.showEnglish}>
            {englishLine}
          </LocalizedTextStack.English>
        </LocalizedTextStack>
      </div>
    );
  }

  return (
    <div className="select-text">
      <LocalizedTextStack className="space-y-0">
        <LocalizedTextStack.Chinese className={tokenPrimaryClassName}>
          {token.textZh}
        </LocalizedTextStack.Chinese>
        <LocalizedTextStack.Pinyin>{pinyinLine}</LocalizedTextStack.Pinyin>
        <LocalizedTextStack.English visible={visibility.showEnglish}>
          {englishLine}
        </LocalizedTextStack.English>
      </LocalizedTextStack>
    </div>
  );
}

function evaluateArrangements(args: {
  sortedQuestions: RearrangeWordsQuestion[];
  arrangedByQuestion: Record<string, string[]>;
  questionNumberStart: number;
}): RearrangeWordsSubmitResult {
  const { sortedQuestions, arrangedByQuestion, questionNumberStart } = args;

  const answeredCount = sortedQuestions.reduce((sum, question) => {
    const arranged = arrangedByQuestion[question.id] ?? EMPTY_ORDER;
    return arranged.length > 0 ? sum + 1 : sum;
  }, 0);

  let correctCount = 0;
  const wrongQuestions: RearrangeWordsSubmitResult["wrongQuestions"] = [];

  sortedQuestions.forEach((question, questionIndex) => {
    const arranged = arrangedByQuestion[question.id] ?? EMPTY_ORDER;
    const tokenTextById = buildTokenTextById(question.tokens);
    const expectedSentence = buildSentenceFromIds(
      tokenTextById,
      question.correctTokenIds,
    );
    const yourSentence = buildSentenceFromIds(tokenTextById, arranged);

    if (areTokenIdsEqual(question.correctTokenIds, arranged)) {
      correctCount += 1;
      return;
    }

    wrongQuestions.push({
      questionOrder: questionNumberStart + questionIndex,
      expectedSentence,
      yourSentence,
      expectedTokenOrder: buildTokenOrderLabel(
        tokenTextById,
        question.correctTokenIds,
      ),
      yourTokenOrder: buildTokenOrderLabel(tokenTextById, arranged),
    });
  });

  const total = sortedQuestions.length;
  const scorePercent = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  return {
    isCorrect: total > 0 && correctCount === total,
    answeredCount,
    correctCount,
    total,
    scorePercent,
    arrangedByQuestion,
    wrongQuestions,
  };
}

export function RearrangeWordsPractice({
  exerciseId,
  title,
  subtitle,
  questionNumberStart = 1,
  questions,
  exampleQuestion,
  visibility,
  variant = "words",
  onVisibilityChange,
  onSubmitResult,
}: RearrangeWordsPracticeProps) {
  const isSentenceVariant = variant === "sentences";
  const sentencePrimaryClassName = isSentenceVariant
    ? "text-[2.35rem] font-medium leading-tight text-stone-900"
    : "text-[2.15rem] font-medium leading-tight text-stone-900";
  const tokenPrimaryClassName = isSentenceVariant
    ? "text-[1.65rem] font-medium leading-tight"
    : "text-[1.45rem] font-medium leading-tight";

  const sortedQuestions = useMemo(
    () => questions.slice().sort((left, right) => left.order - right.order),
    [questions],
  );

  const tokenByQuestionId = useMemo(() => {
    const mapped = new Map<string, Map<string, RearrangeWordsToken>>();

    sortedQuestions.forEach((question) => {
      const tokenMap = new Map<string, RearrangeWordsToken>();
      question.tokens.forEach((token) => {
        tokenMap.set(token.id, token);
      });
      mapped.set(question.id, tokenMap);
    });

    return mapped;
  }, [sortedQuestions]);

  const [arrangedByQuestion, setArrangedByQuestion] =
    useState<Record<string, string[]>>(EMPTY_ARRANGEMENTS);
  const [bankOrderByQuestion, setBankOrderByQuestion] = useState<
    Record<string, string[]>
  >({});
  const [submitted, setSubmitted] = useState(false);
  const resolvedQuestionNumberStart = Number.isFinite(questionNumberStart)
    ? Math.max(1, Math.trunc(questionNumberStart))
    : 1;

  useEffect(() => {
    const nextBankOrder: Record<string, string[]> = {};

    sortedQuestions.forEach((question) => {
      nextBankOrder[question.id] = buildDefaultBankOrder(question.tokens);
    });

    setArrangedByQuestion({});
    setBankOrderByQuestion(nextBankOrder);
    setSubmitted(false);
  }, [exerciseId, sortedQuestions]);

  const evaluation = useMemo(
    () =>
      evaluateArrangements({
        sortedQuestions,
        arrangedByQuestion,
        questionNumberStart: resolvedQuestionNumberStart,
      }),
    [arrangedByQuestion, resolvedQuestionNumberStart, sortedQuestions],
  );

  const showAnswer = visibility.showAnswers || submitted;
  const shouldRevealSentence = !isSentenceVariant && visibility.showSentence;
  const visibilityToggles = [
    {
      id: "show-pinyin",
      label: "Pinyin",
      checked: visibility.showPinyin,
      onChange: (showPinyin: boolean) => onVisibilityChange({ showPinyin }),
    },
    {
      id: "show-english",
      label: "English",
      checked: visibility.showEnglish,
      onChange: (showEnglish: boolean) => onVisibilityChange({ showEnglish }),
    },
    {
      id: "show-answers",
      label: "Answers",
      checked: visibility.showAnswers,
      onChange: (showAnswers: boolean) => onVisibilityChange({ showAnswers }),
    },
  ];

  const exampleTokenById = useMemo(
    () =>
      exampleQuestion ? buildTokenTextById(exampleQuestion.tokens) : new Map(),
    [exampleQuestion],
  );

  const exampleCorrectOrderLabel =
    exampleQuestion && exampleQuestion.correctTokenIds.length > 0
      ? buildTokenOrderLabel(exampleTokenById, exampleQuestion.correctTokenIds)
      : undefined;
  const exampleTokenRecordById = useMemo(() => {
    const mapped = new Map<string, RearrangeWordsToken>();
    (exampleQuestion?.tokens ?? []).forEach((token) => {
      mapped.set(token.id, token);
    });
    return mapped;
  }, [exampleQuestion]);
  const exampleCorrectSequenceLabel =
    isSentenceVariant &&
    exampleQuestion &&
    exampleQuestion.correctTokenIds.length > 0
      ? buildTokenSequenceLabel(
          exampleTokenRecordById,
          exampleQuestion.correctTokenIds,
        )
      : undefined;

  return (
    <section className="exercise-mode-shell grid gap-1.5 rounded-md border border-stone-300 bg-white/95 dark:border-border dark:bg-card/95 p-2.5 shadow-sm sm:p-3 lg:gap-1.5 lg:p-2.5">
      <PracticeHeader
        title={title}
        subtitle={subtitle}
        toggles={visibilityToggles}
      />

      {exampleQuestion ? (
        <section
          className={combineClasses(
            "relative grid gap-1 rounded-md border p-2 pt-5 lg:gap-0.5 lg:p-1.5",
            PRACTICE_EXAMPLE_THEME.row,
          )}
        >
          <div className="pointer-events-none absolute right-2 top-1.5 flex flex-col items-end gap-0">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
              EX
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
              demo
            </span>
          </div>

          <span
            className={combineClasses(
              "inline-flex w-fit rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
              PRACTICE_EXAMPLE_THEME.badge,
            )}
          >
            Example
          </span>

          {shouldRevealSentence ? (
            <LocalizedTextStack
              primary={
                exampleQuestion.sentenceZh ??
                "Arrange the words to form a sentence."
              }
              secondaryLines={resolveSentenceSecondaryLines(
                exampleQuestion,
                visibility,
              )}
              primaryClassName={sentencePrimaryClassName}
              secondaryClassName="text-xs leading-snug text-stone-700"
            />
          ) : isSentenceVariant ? (
            <p className="text-[11px] font-semibold text-primary">
              Follow the fragment labels to arrange the correct sequence.
            </p>
          ) : (
            <>
              <p className="text-[11px] font-semibold text-primary">
                Arrange the words in the correct sequence.
              </p>
              {renderSentenceEnglish(exampleQuestion, visibility)}
            </>
          )}

          <div className="flex flex-wrap gap-1">
            {exampleQuestion.tokens.map((token) => {
              return (
                <span
                  key={`example-token-${token.id}`}
                  className={combineClasses(
                    "inline-flex items-start rounded-md border px-2 py-1",
                    isSentenceVariant
                      ? resolveSentenceTokenTheme(token)
                      : "border-primary/35 dark:border-primary/45 bg-white/80 text-foreground dark:text-primary-foreground",
                  )}
                >
                  {renderTokenLocalizedTextStack({
                    token,
                    visibility,
                    tokenPrimaryClassName,
                    showOrderLabel: isSentenceVariant,
                  })}
                </span>
              );
            })}
          </div>

          {exampleCorrectOrderLabel ? (
            <div className="grid gap-0.5">
              <p className="text-[11px] font-semibold text-primary">
                Correct order: {exampleCorrectOrderLabel}
              </p>
              {exampleCorrectSequenceLabel ? (
                <p className="text-[11px] font-semibold text-primary">
                  Correct sequence: {exampleCorrectSequenceLabel}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {sortedQuestions.length === 0 ? (
        <p className="rounded-md border border-dashed border-stone-300 bg-stone-50 dark:border-border dark:bg-muted/35 px-3 py-2 text-sm text-stone-700">
          No rearrange questions configured.
        </p>
      ) : null}

      {sortedQuestions.map((question, questionIndex) => {
        const displayQuestionNumber =
          resolvedQuestionNumberStart + questionIndex;
        const theme = getPracticePairTheme(questionIndex);
        const arrangedTokenIds = arrangedByQuestion[question.id] ?? EMPTY_ORDER;
        const tokenMap = tokenByQuestionId.get(question.id) ?? new Map();

        const bankOrder =
          bankOrderByQuestion[question.id] ??
          question.tokens.map((token) => token.id);

        const arrangedSet = new Set(arrangedTokenIds);

        const availableTokens = bankOrder
          .map((tokenId) => tokenMap.get(tokenId))
          .filter(
            (token): token is RearrangeWordsToken =>
              Boolean(token) && !arrangedSet.has(token.id),
          );

        const arrangedTokens = arrangedTokenIds
          .map((tokenId) => tokenMap.get(tokenId))
          .filter((token): token is RearrangeWordsToken => Boolean(token));

        const tokenRecordById = new Map(
          question.tokens.map((token) => [token.id, token] as const),
        );

        const tokenTextById = buildTokenTextById(question.tokens);
        const expectedSentence = buildSentenceFromIds(
          tokenTextById,
          question.correctTokenIds,
        );
        const yourSentence = buildSentenceFromIds(
          tokenTextById,
          arrangedTokenIds,
        );
        const expectedSequence = isSentenceVariant
          ? buildTokenSequenceLabel(tokenRecordById, question.correctTokenIds)
          : undefined;

        const isCorrect = areTokenIdsEqual(
          question.correctTokenIds,
          arrangedTokenIds,
        );

        return (
          <article
            key={question.id}
            className={combineClasses(
              "relative grid gap-1 rounded-md border p-2 lg:gap-0.5 lg:p-1.5",
              arrangedTokens.length > 0
                ? theme.row
                : "border-stone-200 bg-stone-50/60 dark:border-border dark:bg-muted/30",
              showAnswer && isCorrect ? "ring-2 ring-primary/35" : "",
              showAnswer && !isCorrect ? "ring-2 ring-destructive/35" : "",
            )}
          >
            <PracticeResultWatermark
              visible={showAnswer}
              state={isCorrect ? "correct" : "wrong"}
            />

            {shouldRevealSentence ? (
              <InlineQuestionLabel questionNumber={displayQuestionNumber}>
                <LocalizedTextStack
                  primary={
                    question.sentenceZh ??
                    "Arrange the words to form a sentence."
                  }
                  secondaryLines={resolveSentenceSecondaryLines(
                    question,
                    visibility,
                  )}
                  primaryClassName={sentencePrimaryClassName}
                  secondaryClassName="text-xs leading-snug text-stone-700"
                />
              </InlineQuestionLabel>
            ) : isSentenceVariant ? (
              <InlineQuestionLabel questionNumber={displayQuestionNumber}>
                <p className="text-[11px] font-semibold text-stone-600">
                  Arrange the fragments in the correct sequence.
                </p>
              </InlineQuestionLabel>
            ) : (
              <InlineQuestionLabel questionNumber={displayQuestionNumber}>
                <div>
                  <p className="text-[11px] font-semibold text-stone-600">
                    Arrange the words in the correct sequence.
                  </p>
                  {renderSentenceEnglish(question, visibility)}
                </div>
              </InlineQuestionLabel>
            )}

            <div className="rounded-md border border-stone-300/80 bg-white/80 p-2 dark:border-border dark:bg-card/80">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-600">
                Your arrangement
              </p>

              {arrangedTokens.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-1">
                  {arrangedTokens.map((token) => {
                    return (
                      <button
                        key={`${question.id}-arranged-${token.id}`}
                        type="button"
                        className={combineClasses(
                          "inline-flex items-start rounded-md border px-2 py-1 text-left transition hover:brightness-95",
                          isSentenceVariant
                            ? resolveSentenceTokenTheme(token)
                            : theme.badge,
                        )}
                        onClick={(event) => {
                          if (hasSelectionWithin(event.currentTarget)) {
                            event.preventDefault();
                            event.stopPropagation();
                            return;
                          }
                          setSubmitted(false);

                          setArrangedByQuestion((current) => {
                            const arranged =
                              current[question.id] ?? EMPTY_ORDER;
                            const next = arranged.filter(
                              (tokenId) => tokenId !== token.id,
                            );

                            if (next.length === 0) {
                              const clone = { ...current };
                              delete clone[question.id];
                              return clone;
                            }

                            return {
                              ...current,
                              [question.id]: next,
                            };
                          });
                        }}
                        title="Remove token"
                      >
                        {renderTokenLocalizedTextStack({
                          token,
                          visibility,
                          tokenPrimaryClassName,
                          showOrderLabel: isSentenceVariant,
                        })}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1 text-xs font-semibold text-stone-500">
                  Click words below to start arranging.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {availableTokens.map((token) => {
                return (
                  <button
                    key={`${question.id}-bank-${token.id}`}
                    type="button"
                    className={combineClasses(
                      "inline-flex items-start rounded-md border px-2 py-1 text-left transition hover:brightness-95",
                      isSentenceVariant
                        ? resolveSentenceTokenTheme(token)
                        : theme.option,
                    )}
                    onClick={(event) => {
                      if (hasSelectionWithin(event.currentTarget)) {
                        event.preventDefault();
                        event.stopPropagation();
                        return;
                      }
                      setSubmitted(false);

                      setArrangedByQuestion((current) => {
                        const arranged = current[question.id] ?? EMPTY_ORDER;
                        if (arranged.includes(token.id)) {
                          return current;
                        }

                        return {
                          ...current,
                          [question.id]: [...arranged, token.id],
                        };
                      });
                    }}
                  >
                    {renderTokenLocalizedTextStack({
                      token,
                      visibility,
                      tokenPrimaryClassName,
                      showOrderLabel: isSentenceVariant,
                    })}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                className="inline-flex h-7 items-center justify-center rounded-md border border-stone-300 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-50 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/14 dark:hover:text-primary-foreground"
                onClick={() => {
                  setSubmitted(false);

                  setArrangedByQuestion((current) => {
                    const arranged = current[question.id] ?? EMPTY_ORDER;
                    if (arranged.length === 0) {
                      return current;
                    }

                    const next = arranged.slice(0, -1);
                    if (next.length === 0) {
                      const clone = { ...current };
                      delete clone[question.id];
                      return clone;
                    }

                    return {
                      ...current,
                      [question.id]: next,
                    };
                  });
                }}
              >
                Undo
              </button>

              <button
                type="button"
                className="inline-flex h-7 items-center justify-center rounded-md border border-stone-300 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-50 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/14 dark:hover:text-primary-foreground"
                onClick={() => {
                  setSubmitted(false);

                  setArrangedByQuestion((current) => {
                    if (!current[question.id]) {
                      return current;
                    }

                    const clone = { ...current };
                    delete clone[question.id];
                    return clone;
                  });
                }}
              >
                Reset
              </button>

              <button
                type="button"
                className="inline-flex h-7 items-center justify-center rounded-md border border-stone-300 bg-white px-2 text-[11px] font-semibold text-stone-700 transition hover:bg-stone-50 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-primary/45 dark:hover:bg-primary/14 dark:hover:text-primary-foreground"
                onClick={() => {
                  setSubmitted(false);

                  setBankOrderByQuestion((current) => {
                    const existing =
                      current[question.id] ??
                      buildDefaultBankOrder(question.tokens);

                    return {
                      ...current,
                      [question.id]: toShuffledIds(existing),
                    };
                  });
                }}
              >
                Shuffle Left
              </button>
            </div>

            {showAnswer ? (
              <section className="grid gap-1 rounded-md border border-emerald-300/70 bg-emerald-50/75 p-2 dark:border-emerald-500/45 dark:bg-emerald-500/12">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Correct answer
                </p>
                <p className="text-xl font-medium leading-tight text-emerald-900 dark:text-emerald-100 sm:text-2xl">
                  {expectedSentence || "-"}
                </p>
                {renderSentenceEnglish(question, visibility)}
                {expectedSequence ? (
                  <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    Sequence: {expectedSequence}
                  </p>
                ) : null}
              </section>
            ) : null}
          </article>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-stone-600">
          {evaluation.answeredCount}/{sortedQuestions.length} answered
        </span>
        <button
          type="button"
          className="inline-flex h-9 items-center justify-center rounded-md border border-primary/35 bg-primary/15 px-3 text-xs font-semibold text-primary transition hover:bg-primary/22 dark:border-primary/45 dark:bg-primary/25 dark:text-primary-foreground dark:hover:bg-primary/35"
          onClick={() => {
            const result = evaluation;
            setSubmitted(true);
            onSubmitResult?.(result);
          }}
        >
          Submit
        </button>
      </div>

      {submitted ? (
        <section className="grid gap-2 rounded-md border border-stone-200 bg-stone-50/80 dark:border-border dark:bg-muted/35 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm font-bold text-stone-900">Result</strong>
            <span className="rounded-md border border-primary/35 bg-primary/15 px-2 py-1 text-xs font-semibold text-primary dark:border-primary/45 dark:bg-primary/25 dark:text-primary-foreground">
              Score: {evaluation.correctCount}/{evaluation.total} (
              {evaluation.scorePercent}%)
            </span>
          </div>

          {evaluation.wrongQuestions.length > 0 ? (
            <div className="grid gap-1">
              <p className="text-xs font-semibold text-destructive">
                Wrong Answers ({evaluation.wrongQuestions.length})
              </p>

              {evaluation.wrongQuestions.map((wrong) => (
                <article
                  key={`wrong-${wrong.questionOrder}-${wrong.expectedTokenOrder}`}
                  className="rounded-md border border-destructive/35 bg-destructive/10 px-2 py-1 dark:border-destructive/45 dark:bg-destructive/18"
                >
                  <p className="text-xs font-semibold text-destructive">
                    Q{wrong.questionOrder}
                  </p>
                  <p className="text-[11px] text-destructive">
                    Your order: {wrong.yourTokenOrder}
                  </p>
                  <p className="text-[11px] text-destructive">
                    Your sentence: {wrong.yourSentence || "Not answered"}
                  </p>
                  <p className="text-[11px] font-semibold text-primary">
                    Correct order: {wrong.expectedTokenOrder}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-md border border-primary/35 bg-primary/10 px-2 py-1 text-xs font-semibold text-primary dark:border-primary/45 dark:bg-primary/18 dark:text-primary-foreground">
              Excellent. All arrangements are correct.
            </p>
          )}
        </section>
      ) : null}
    </section>
  );
}
