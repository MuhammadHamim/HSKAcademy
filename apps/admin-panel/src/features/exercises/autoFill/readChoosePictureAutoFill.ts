import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

const ANSWER_CHOICES = ["A", "B", "C", "D", "E", "F"] as const;

type BilingualBlock = {
  zh: string;
  en: string;
  answer?: string;
};

const EXAMPLE_HEADING_REGEX = /^example(?:\s+\d+)?\s*[:：]?$/i;
const QUESTION_HEADING_REGEX = /^question\s+\d+\s*[:：]?$/i;
const ANSWER_KEY_HEADING_REGEX = /^answer\s*key\s*[:：]?$/i;
const ANSWER_LINE_REGEX = /^answer\s*[:：]\s*(.+)$/i;
const CHINESE_LABEL_REGEX = /^(?:chinese|中文)\s*[:：]?\s*(.*)$/i;
const ENGLISH_LABEL_REGEX = /^(?:english|英文)\s*[:：]?\s*(.*)$/i;

function normalizeLineBreaks(input: string) {
  return input.replace(/\r\n?/g, "\n");
}

function containsChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function normalizeText(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

function normalizeAnswerLetter(value: string) {
  const letter = value.match(/\b([A-F])\b/i)?.[1]?.toUpperCase();
  if (!letter) {
    return undefined;
  }

  return ANSWER_CHOICES.includes(letter as (typeof ANSWER_CHOICES)[number])
    ? letter
    : undefined;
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
    .filter(Boolean)
    .filter(
      (line) =>
        !CHINESE_LABEL_REGEX.test(line) &&
        !ENGLISH_LABEL_REGEX.test(line) &&
        !ANSWER_LINE_REGEX.test(line),
    );

  if (headingCandidates.length < 2) {
    throw new Error(
      "Unable to parse title lines. Add Chinese and English title lines before Example.",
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

function collectBilingualBlock(lines: string[], startIndex: number) {
  const zhLines: string[] = [];
  const enLines: string[] = [];
  let answer: string | undefined;
  let mode: "none" | "zh" | "en" = "none";
  let index = startIndex;

  for (; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";

    if (
      QUESTION_HEADING_REGEX.test(current) ||
      EXAMPLE_HEADING_REGEX.test(current) ||
      ANSWER_KEY_HEADING_REGEX.test(current)
    ) {
      break;
    }

    if (!current) {
      continue;
    }

    const answerMatch = current.match(ANSWER_LINE_REGEX);
    if (answerMatch) {
      answer = normalizeAnswerLetter(answerMatch[1] ?? "");
      continue;
    }

    const zhMatch = current.match(CHINESE_LABEL_REGEX);
    if (zhMatch) {
      mode = "zh";
      const inlineValue = zhMatch[1]?.trim() ?? "";
      if (inlineValue) {
        zhLines.push(inlineValue);
      }
      continue;
    }

    const enMatch = current.match(ENGLISH_LABEL_REGEX);
    if (enMatch) {
      mode = "en";
      const inlineValue = enMatch[1]?.trim() ?? "";
      if (inlineValue) {
        enLines.push(inlineValue);
      }
      continue;
    }

    if (mode === "zh") {
      zhLines.push(current);
    } else if (mode === "en") {
      enLines.push(current);
    }
  }

  return {
    block: {
      zh: normalizeText(zhLines.join("\n")),
      en: normalizeText(enLines.join("\n")),
      answer,
    } satisfies BilingualBlock,
    nextIndex: index,
  };
}

function parseExampleBlock(lines: string[]) {
  const exampleIndex = lines.findIndex((line) =>
    EXAMPLE_HEADING_REGEX.test(line.trim()),
  );

  if (exampleIndex < 0) {
    throw new Error("Example block is missing.");
  }

  const { block } = collectBilingualBlock(lines, exampleIndex + 1);
  if (!block.zh || !block.en) {
    throw new Error(
      "Example must include Chinese and English text (single-line or multi-line).",
    );
  }

  return block;
}

function parseQuestionBlocks(lines: string[]) {
  const questionBlocks: BilingualBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!QUESTION_HEADING_REGEX.test(current)) {
      continue;
    }

    const { block, nextIndex } = collectBilingualBlock(lines, index + 1);
    if (!block.zh || !block.en) {
      throw new Error(
        `Question block near "${current}" is incomplete. Add Chinese and English content.`,
      );
    }

    questionBlocks.push(block);
    index = Math.max(index, nextIndex - 1);
  }

  if (questionBlocks.length === 0) {
    throw new Error("No question blocks found. Add lines like 'Question 16:'.");
  }

  return questionBlocks;
}

function parseAnswerKeyLetters(lines: string[]) {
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

  const letters = (answerKeyText.match(/\b[A-F]\b/gi) ?? []).map((letter) =>
    letter.toUpperCase(),
  );

  if (letters.length === 0) {
    throw new Error("Could not parse Answer Key letters. Use A-F values.");
  }

  return letters;
}

function getMissingExampleAnswer(questionAnswers: string[]) {
  const usedAnswers = new Set(questionAnswers);
  return ANSWER_CHOICES.find((choice) => !usedAnswers.has(choice));
}

function toPictureOrders(questionAnswers: string[], exampleAnswer: string) {
  const uniqueOrderSet = new Set<string>();

  for (const answer of questionAnswers) {
    if (ANSWER_CHOICES.includes(answer as (typeof ANSWER_CHOICES)[number])) {
      uniqueOrderSet.add(answer);
    }
  }

  if (
    ANSWER_CHOICES.includes(exampleAnswer as (typeof ANSWER_CHOICES)[number])
  ) {
    uniqueOrderSet.add(exampleAnswer);
  }

  if (uniqueOrderSet.size < 2) {
    uniqueOrderSet.add("A");
    uniqueOrderSet.add("B");
  }

  return ANSWER_CHOICES.filter((choice) => uniqueOrderSet.has(choice));
}

function toQuestionPayload(
  block: BilingualBlock,
  index: number,
  answer: string,
) {
  return {
    zh: block.zh,
    en: block.en,
    pinyin: toPinyin(block.zh.replace(/\n+/g, " ")),
    order: index + 1,
    answer,
  };
}

export function parseReadChoosePictureAutoFill(
  input: string,
): ExerciseAutoFillResult {
  const normalizedInput = normalizeLineBreaks(input).trim();
  if (!normalizedInput) {
    throw new Error("Paste text is empty.");
  }

  const lines = normalizedInput.split("\n");
  const { titleZh, titleEn } = parseTitles(lines);
  const exampleBlock = parseExampleBlock(lines);
  const questionBlocks = parseQuestionBlocks(lines);
  const answerKeyLetters = parseAnswerKeyLetters(lines);

  if (answerKeyLetters.length < questionBlocks.length) {
    throw new Error(
      `Answer key has ${answerKeyLetters.length} values but ${questionBlocks.length} questions were parsed.`,
    );
  }

  const questionAnswers = questionBlocks.map(
    (_, index) => answerKeyLetters[index] ?? ANSWER_CHOICES[index] ?? "A",
  );

  const exampleAnswer =
    exampleBlock.answer ??
    getMissingExampleAnswer(questionAnswers) ??
    ANSWER_CHOICES[0];

  const pictures = toPictureOrders(questionAnswers, exampleAnswer).map(
    (order) => ({
      url: "",
      order,
    }),
  );

  const questions = questionBlocks.map((block, index) =>
    toQuestionPayload(block, index, questionAnswers[index] ?? "A"),
  );

  const example = {
    zh: exampleBlock.zh,
    en: exampleBlock.en,
    pinyin: toPinyin(exampleBlock.zh.replace(/\n+/g, " ")),
    order: 0,
    answer: exampleAnswer,
  };

  return {
    type: "read-choose-picture",
    titleZh,
    titleEn,
    payloadPatch: {
      pictures,
      questions,
      example,
    },
    summary: `Auto-filled ${questions.length} read picture-choice questions; example answer set to ${exampleAnswer}.`,
  };
}
