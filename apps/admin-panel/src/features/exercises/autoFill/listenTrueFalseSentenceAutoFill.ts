import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

type TrueFalseSentenceExerciseType =
  | "listen-decide-true-false-sentence"
  | "read-decide-true-false-sentence";

type TrueFalseSentenceBlock = {
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  questionZh: string;
  questionEn: string;
  questionPinyin: string;
  answer?: boolean;
};

const EXAMPLE_HEADING_REGEX = /^example(?:\s+\d+)?\s*[:：]?$/i;
const QUESTION_HEADING_REGEX = /^question\s+\d+\s*[:：]?$/i;
const ANSWER_KEY_HEADING_REGEX = /^answer\s*key\s*[:：]?$/i;
const ANSWER_LINE_REGEX = /^answer\s*[:：]\s*(.+)$/i;

const SENTENCE_ZH_LABEL_REGEX =
  /^(?:sentence\s*\((?:chinese|中文)\)|sentence\s*(?:chinese|zh)|句子(?:\s*[（(](?:中文|chinese|zh)[)）])?)\s*[:：]?\s*(.*)$/i;
const SENTENCE_EN_LABEL_REGEX =
  /^(?:sentence\s*\((?:english|英文)\)|sentence\s*(?:english|en)|句子(?:\s*[（(](?:英文|english|en)[)）])?)\s*[:：]?\s*(.*)$/i;
const SENTENCE_PINYIN_LABEL_REGEX =
  /^(?:sentence\s*\((?:pinyin|拼音)\)|sentence\s*pinyin|句子(?:\s*[（(](?:拼音|pinyin)[)）])?)\s*[:：]?\s*(.*)$/i;

const QUESTION_ZH_LABEL_REGEX =
  /^(?:question\s*\((?:chinese|中文)\)|question\s*(?:chinese|zh)|问题(?:\s*[（(](?:中文|chinese|zh)[)）])?)\s*[:：]?\s*(.*)$/i;
const QUESTION_EN_LABEL_REGEX =
  /^(?:question\s*\((?:english|英文)\)|question\s*(?:english|en)|问题(?:\s*[（(](?:英文|english|en)[)）])?)\s*[:：]?\s*(.*)$/i;
const QUESTION_PINYIN_LABEL_REGEX =
  /^(?:question\s*\((?:pinyin|拼音)\)|question\s*pinyin|问题(?:\s*[（(](?:拼音|pinyin)[)）])?)\s*[:：]?\s*(.*)$/i;

function normalizeLineBreaks(input: string) {
  return input.replace(/\r\n?/g, "\n");
}

function containsChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function normalizeMultilineText(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

function stripQuestionPrefix(text: string) {
  return text.replace(/^[★☆*•\-\s]+/, "").trim();
}

function parseBooleanToken(rawToken: string): boolean | null {
  const token = rawToken.trim().toLowerCase();
  if (!token) {
    return null;
  }

  if (
    token === "✓" ||
    token === "✔" ||
    token === "√" ||
    token === "true" ||
    token === "t"
  ) {
    return true;
  }

  if (
    token === "✗" ||
    token === "✘" ||
    token === "×" ||
    token === "false" ||
    token === "f"
  ) {
    return false;
  }

  return null;
}

function parseTitles(lines: string[]) {
  const firstBlockIndex = lines.findIndex((line) => {
    const trimmed = line.trim();
    return (
      EXAMPLE_HEADING_REGEX.test(trimmed) ||
      QUESTION_HEADING_REGEX.test(trimmed) ||
      ANSWER_KEY_HEADING_REGEX.test(trimmed)
    );
  });

  const headingCandidates = lines
    .slice(0, firstBlockIndex >= 0 ? firstBlockIndex : lines.length)
    .map((line) => line.trim())
    .filter(Boolean);

  if (headingCandidates.length < 2) {
    throw new Error(
      "Unable to parse title lines. Add Chinese and English title lines before Example/Question blocks.",
    );
  }

  const firstLine = headingCandidates[0] ?? "";
  const secondLine = headingCandidates[1] ?? "";
  const titleZh =
    headingCandidates.find((line) => containsChinese(line)) ?? firstLine;
  const titleEn =
    headingCandidates.find(
      (line) => !containsChinese(line) && line !== titleZh,
    ) ?? secondLine;

  if (!titleZh.trim() || !titleEn.trim()) {
    throw new Error("Both Chinese and English titles are required.");
  }

  return {
    titleZh: titleZh.trim(),
    titleEn: titleEn.trim(),
  };
}

function collectTrueFalseSentenceBlock(lines: string[], startIndex: number) {
  const fields: Record<
    | "sentenceZh"
    | "sentenceEn"
    | "sentencePinyin"
    | "questionZh"
    | "questionEn"
    | "questionPinyin",
    string[]
  > = {
    sentenceZh: [],
    sentenceEn: [],
    sentencePinyin: [],
    questionZh: [],
    questionEn: [],
    questionPinyin: [],
  };

  let mode:
    | "sentenceZh"
    | "sentenceEn"
    | "sentencePinyin"
    | "questionZh"
    | "questionEn"
    | "questionPinyin"
    | "none" = "none";
  let parsedAnswer: boolean | undefined;
  let index = startIndex;

  for (; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";

    if (
      EXAMPLE_HEADING_REGEX.test(current) ||
      QUESTION_HEADING_REGEX.test(current) ||
      ANSWER_KEY_HEADING_REGEX.test(current)
    ) {
      break;
    }

    if (!current) {
      continue;
    }

    const answerMatch = current.match(ANSWER_LINE_REGEX);
    if (answerMatch) {
      const answerToken = answerMatch[1]?.trim() ?? "";
      const tokenMatches =
        answerToken.match(/✓|✔|√|✗|✘|×|\btrue\b|\bfalse\b|\bt\b|\bf\b/gi) ?? [];
      const parsed = tokenMatches
        .map((token) => parseBooleanToken(token))
        .find((value): value is boolean => value !== null);

      if (typeof parsed === "boolean") {
        parsedAnswer = parsed;
      }
      continue;
    }

    const sentenceZhMatch = current.match(SENTENCE_ZH_LABEL_REGEX);
    if (sentenceZhMatch) {
      mode = "sentenceZh";
      const inlineValue = sentenceZhMatch[1]?.trim() ?? "";
      if (inlineValue) {
        fields.sentenceZh.push(inlineValue);
      }
      continue;
    }

    const sentenceEnMatch = current.match(SENTENCE_EN_LABEL_REGEX);
    if (sentenceEnMatch) {
      mode = "sentenceEn";
      const inlineValue = sentenceEnMatch[1]?.trim() ?? "";
      if (inlineValue) {
        fields.sentenceEn.push(inlineValue);
      }
      continue;
    }

    const sentencePinyinMatch = current.match(SENTENCE_PINYIN_LABEL_REGEX);
    if (sentencePinyinMatch) {
      mode = "sentencePinyin";
      const inlineValue = sentencePinyinMatch[1]?.trim() ?? "";
      if (inlineValue) {
        fields.sentencePinyin.push(inlineValue);
      }
      continue;
    }

    const questionZhMatch = current.match(QUESTION_ZH_LABEL_REGEX);
    if (questionZhMatch) {
      mode = "questionZh";
      const inlineValue = stripQuestionPrefix(questionZhMatch[1]?.trim() ?? "");
      if (inlineValue) {
        fields.questionZh.push(inlineValue);
      }
      continue;
    }

    const questionEnMatch = current.match(QUESTION_EN_LABEL_REGEX);
    if (questionEnMatch) {
      mode = "questionEn";
      const inlineValue = stripQuestionPrefix(questionEnMatch[1]?.trim() ?? "");
      if (inlineValue) {
        fields.questionEn.push(inlineValue);
      }
      continue;
    }

    const questionPinyinMatch = current.match(QUESTION_PINYIN_LABEL_REGEX);
    if (questionPinyinMatch) {
      mode = "questionPinyin";
      const inlineValue = questionPinyinMatch[1]?.trim() ?? "";
      if (inlineValue) {
        fields.questionPinyin.push(inlineValue);
      }
      continue;
    }

    if (mode === "questionZh" || mode === "questionEn") {
      fields[mode].push(stripQuestionPrefix(current));
      continue;
    }

    if (mode !== "none") {
      fields[mode].push(current);
    }
  }

  return {
    block: {
      sentenceZh: normalizeMultilineText(fields.sentenceZh.join("\n")),
      sentenceEn: normalizeMultilineText(fields.sentenceEn.join("\n")),
      sentencePinyin: normalizeMultilineText(fields.sentencePinyin.join("\n")),
      questionZh: normalizeMultilineText(fields.questionZh.join("\n")),
      questionEn: normalizeMultilineText(fields.questionEn.join("\n")),
      questionPinyin: normalizeMultilineText(fields.questionPinyin.join("\n")),
      answer: parsedAnswer,
    } satisfies TrueFalseSentenceBlock,
    nextIndex: index,
  };
}

function parseExampleBlocks(lines: string[]) {
  const examples: TrueFalseSentenceBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!EXAMPLE_HEADING_REGEX.test(current)) {
      continue;
    }

    const { block, nextIndex } = collectTrueFalseSentenceBlock(
      lines,
      index + 1,
    );
    if (
      !block.sentenceZh ||
      !block.sentenceEn ||
      !block.questionZh ||
      !block.questionEn
    ) {
      throw new Error(
        `Example block near "${current}" is incomplete. Include sentence/question Chinese and English fields.`,
      );
    }

    examples.push(block);
    index = Math.max(index, nextIndex - 1);
  }

  if (examples.length === 0) {
    throw new Error("No example blocks found. Add lines like 'Example 1:'.");
  }

  return examples;
}

function parseQuestionBlocks(lines: string[]) {
  const questions: TrueFalseSentenceBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!QUESTION_HEADING_REGEX.test(current)) {
      continue;
    }

    const { block, nextIndex } = collectTrueFalseSentenceBlock(
      lines,
      index + 1,
    );
    if (
      !block.sentenceZh ||
      !block.sentenceEn ||
      !block.questionZh ||
      !block.questionEn
    ) {
      throw new Error(
        `Question block near "${current}" is incomplete. Include sentence/question Chinese and English fields.`,
      );
    }

    questions.push(block);
    index = Math.max(index, nextIndex - 1);
  }

  if (questions.length === 0) {
    throw new Error("No question blocks found. Add lines like 'Question 6:'.");
  }

  return questions;
}

function parseAnswerKey(lines: string[]) {
  const answerKeyIndex = lines.findIndex((line) =>
    ANSWER_KEY_HEADING_REGEX.test(line.trim()),
  );

  if (answerKeyIndex < 0) {
    throw new Error("Answer Key section is missing.");
  }

  const answerKeyText = lines
    .slice(answerKeyIndex + 1)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");

  const answerTokens =
    answerKeyText.match(/✓|✔|√|✗|✘|×|\btrue\b|\bfalse\b|\bt\b|\bf\b/gi) ?? [];

  const parsedAnswers = answerTokens
    .map((token) => parseBooleanToken(token))
    .filter((value): value is boolean => value !== null);

  if (parsedAnswers.length === 0) {
    throw new Error(
      "Could not parse answer key values. Use ✓/✗ or true/false tokens.",
    );
  }

  return parsedAnswers;
}

function toCanonicalQuestionPayload(
  block: TrueFalseSentenceBlock,
  index: number,
  answer: boolean,
) {
  const sentenceZh = block.sentenceZh;
  const questionZh = block.questionZh;

  return {
    sentenceZh,
    sentenceEn: block.sentenceEn,
    sentencePinyin:
      block.sentencePinyin || toPinyin(sentenceZh.replace(/\n+/g, " ")),
    zh: questionZh,
    en: block.questionEn,
    pinyin: block.questionPinyin || toPinyin(questionZh.replace(/\n+/g, " ")),
    order: index + 1,
    answer,
  };
}

function parseTrueFalseSentenceAutoFill(
  input: string,
  type: TrueFalseSentenceExerciseType,
): ExerciseAutoFillResult {
  const normalizedInput = normalizeLineBreaks(input).trim();
  if (!normalizedInput) {
    throw new Error("Paste text is empty.");
  }

  const lines = normalizedInput.split("\n");
  const { titleZh, titleEn } = parseTitles(lines);
  const examples = parseExampleBlocks(lines);
  const questionBlocks = parseQuestionBlocks(lines);
  const answerKey = parseAnswerKey(lines);

  if (answerKey.length < questionBlocks.length) {
    throw new Error(
      `Answer key has ${answerKey.length} values but ${questionBlocks.length} questions were parsed.`,
    );
  }

  const questions = questionBlocks.map((questionBlock, index) =>
    toCanonicalQuestionPayload(questionBlock, index, answerKey[index] ?? false),
  );

  const exampleSource =
    examples.find((entry) => typeof entry.answer === "boolean") ?? examples[0];

  if (!exampleSource) {
    throw new Error("Example block is missing.");
  }

  const exampleAnswer =
    typeof exampleSource.answer === "boolean"
      ? exampleSource.answer
      : (answerKey[0] ?? true);
  const example = {
    ...toCanonicalQuestionPayload(exampleSource, 0, exampleAnswer),
    order: 0,
  };

  return {
    type,
    titleZh,
    titleEn,
    payloadPatch: {
      questions,
      example,
    },
    summary: `Auto-filled ${questions.length} true/false items with sentence context and example answer ${exampleAnswer ? "True" : "False"}.`,
  };
}

export function parseListenTrueFalseSentenceAutoFill(
  input: string,
): ExerciseAutoFillResult {
  return parseTrueFalseSentenceAutoFill(
    input,
    "listen-decide-true-false-sentence",
  );
}

export function parseReadTrueFalseSentenceAutoFill(
  input: string,
): ExerciseAutoFillResult {
  return parseTrueFalseSentenceAutoFill(
    input,
    "read-decide-true-false-sentence",
  );
}
