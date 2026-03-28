import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

type SentencePictureBlock = {
  sentenceZh: string;
  sentenceEn: string;
  sentencePinyin: string;
  picture: string;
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
const PICTURE_LABEL_REGEX = /^(?:picture|图片)\s*[:：]?\s*(.*)$/i;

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

function normalizePictureValue(rawValue: string) {
  const value = rawValue.trim();
  if (!value) {
    return "";
  }

  const normalized = value
    .replace(/[\[\]<>]/g, "")
    .trim()
    .toLowerCase();
  return normalized === "url" ? "" : value;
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

function collectSentencePictureBlocks(lines: string[], startIndex: number) {
  const blocks: SentencePictureBlock[] = [];
  let mode: "none" | "sentenceZh" | "sentenceEn" | "sentencePinyin" = "none";
  let sentenceZhLines: string[] = [];
  let sentenceEnLines: string[] = [];
  let sentencePinyinLines: string[] = [];
  let picture = "";
  let parsedAnswer: boolean | undefined;
  let index = startIndex;

  const pushBlock = () => {
    const sentenceZh = normalizeMultilineText(sentenceZhLines.join("\n"));
    const sentenceEn = normalizeMultilineText(sentenceEnLines.join("\n"));
    const sentencePinyin = normalizeMultilineText(
      sentencePinyinLines.join("\n"),
    );

    if (!sentenceZh && !sentenceEn && !picture) {
      return;
    }

    blocks.push({
      sentenceZh,
      sentenceEn,
      sentencePinyin,
      picture,
      answer: parsedAnswer,
    });

    sentenceZhLines = [];
    sentenceEnLines = [];
    sentencePinyinLines = [];
    picture = "";
    parsedAnswer = undefined;
    mode = "none";
  };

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
      if (sentenceZhLines.length > 0 || sentenceEnLines.length > 0 || picture) {
        pushBlock();
      }

      mode = "sentenceZh";
      const inlineValue = sentenceZhMatch[1]?.trim() ?? "";
      if (inlineValue) {
        sentenceZhLines.push(inlineValue);
      }
      continue;
    }

    const sentenceEnMatch = current.match(SENTENCE_EN_LABEL_REGEX);
    if (sentenceEnMatch) {
      mode = "sentenceEn";
      const inlineValue = sentenceEnMatch[1]?.trim() ?? "";
      if (inlineValue) {
        sentenceEnLines.push(inlineValue);
      }
      continue;
    }

    const sentencePinyinMatch = current.match(SENTENCE_PINYIN_LABEL_REGEX);
    if (sentencePinyinMatch) {
      mode = "sentencePinyin";
      const inlineValue = sentencePinyinMatch[1]?.trim() ?? "";
      if (inlineValue) {
        sentencePinyinLines.push(inlineValue);
      }
      continue;
    }

    const pictureMatch = current.match(PICTURE_LABEL_REGEX);
    if (pictureMatch) {
      picture = normalizePictureValue(pictureMatch[1]?.trim() ?? "");
      continue;
    }

    if (mode === "sentenceZh") {
      sentenceZhLines.push(current);
    } else if (mode === "sentenceEn") {
      sentenceEnLines.push(current);
    } else if (mode === "sentencePinyin") {
      sentencePinyinLines.push(current);
    }
  }

  pushBlock();

  return {
    blocks,
    nextIndex: index,
  };
}

function parseExampleBlocks(lines: string[]) {
  const examples: SentencePictureBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!EXAMPLE_HEADING_REGEX.test(current)) {
      continue;
    }

    const { blocks, nextIndex } = collectSentencePictureBlocks(
      lines,
      index + 1,
    );

    if (blocks.length === 0) {
      throw new Error(
        `Example block near "${current}" is incomplete. Include sentence Chinese and English lines.`,
      );
    }

    examples.push(...blocks);
    index = Math.max(index, nextIndex - 1);
  }

  if (examples.length === 0) {
    throw new Error("No example blocks found. Add lines like 'Example:'.");
  }

  return examples;
}

function parseQuestionBlocks(lines: string[]) {
  const questions: SentencePictureBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!QUESTION_HEADING_REGEX.test(current)) {
      continue;
    }

    const { blocks, nextIndex } = collectSentencePictureBlocks(
      lines,
      index + 1,
    );

    const firstBlock = blocks[0];
    if (!firstBlock || !firstBlock.sentenceZh || !firstBlock.sentenceEn) {
      throw new Error(
        `Question block near "${current}" is incomplete. Include sentence Chinese and English lines.`,
      );
    }

    questions.push(firstBlock);
    index = Math.max(index, nextIndex - 1);
  }

  if (questions.length === 0) {
    throw new Error("No question blocks found. Add lines like 'Question 1:'.");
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
  block: SentencePictureBlock,
  index: number,
  answer: boolean,
) {
  return {
    zh: block.sentenceZh,
    en: block.sentenceEn,
    pinyin:
      block.sentencePinyin || toPinyin(block.sentenceZh.replace(/\n+/g, " ")),
    picture: block.picture,
    order: index + 1,
    answer,
  };
}

export function parseListenTrueFalsePictureAutoFill(
  input: string,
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

  const payloadPatch: Record<string, unknown> = {
    questions,
  };

  if (exampleSource && exampleSource.picture) {
    const exampleAnswer =
      typeof exampleSource.answer === "boolean"
        ? exampleSource.answer
        : (answerKey[0] ?? true);

    payloadPatch.example = {
      ...toCanonicalQuestionPayload(exampleSource, 0, exampleAnswer),
      order: 0,
    };
  }

  const missingPictures = questions.filter(
    (question) => !question.picture,
  ).length;

  return {
    type: "listen-decide-true-false-picture",
    titleZh,
    titleEn,
    payloadPatch,
    summary:
      missingPictures > 0
        ? `Auto-filled ${questions.length} true/false picture items. ${missingPictures} question(s) still need picture URLs.`
        : `Auto-filled ${questions.length} true/false picture items with picture URLs.`,
  };
}
