import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

const ANSWER_CHOICES = ["A", "B", "C", "D", "E", "F"] as const;

type BilingualBlock = {
  zh: string;
  en: string;
};

const EXAMPLE_HEADING_REGEX = /^example\s*[:：]?$/i;
const QUESTION_HEADING_REGEX = /^question\s+\d+\s*[:：]?$/i;
const ANSWER_KEY_HEADING_REGEX = /^answer\s*key\s*[:：]?$/i;
const CHINESE_LABEL_REGEX = /^(?:chinese|中文)\s*[:：]?\s*(.*)$/i;
const ENGLISH_LABEL_REGEX = /^(?:english|英文)\s*[:：]?\s*(.*)$/i;

function normalizeLineBreaks(input: string) {
  return input.replace(/\r\n?/g, "\n");
}

function containsChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function normalizeDialogueText(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

function parseTitles(lines: string[]) {
  const exampleIndex = lines.findIndex((line) =>
    EXAMPLE_HEADING_REGEX.test(line.trim()),
  );

  const headingCandidates = lines
    .slice(0, exampleIndex >= 0 ? exampleIndex : lines.length)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter(
      (line) =>
        !CHINESE_LABEL_REGEX.test(line) &&
        !ENGLISH_LABEL_REGEX.test(line) &&
        !QUESTION_HEADING_REGEX.test(line) &&
        !ANSWER_KEY_HEADING_REGEX.test(line),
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
      zh: normalizeDialogueText(zhLines.join("\n")),
      en: normalizeDialogueText(enLines.join("\n")),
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
      "Example must include both Chinese and English text (single-line or multi-line).",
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
        `Question block near \"${current}\" is incomplete. Add Chinese and English content (single-line or multi-line).`,
      );
    }

    questionBlocks.push(block);
    index = Math.max(index, nextIndex - 1);
  }

  if (questionBlocks.length === 0) {
    throw new Error("No question blocks found. Add lines like 'Question 1:'.");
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
    throw new Error(
      "Could not parse answers from Answer Key. Use letters A-F.",
    );
  }

  return letters;
}

function getExampleAnswer(questionAnswers: string[]) {
  const usedAnswers = new Set(questionAnswers);
  const missingAnswer = ANSWER_CHOICES.find(
    (choice) => !usedAnswers.has(choice),
  );
  return missingAnswer ?? ANSWER_CHOICES[0];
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

export function parseListenChoosePictureAutoFill(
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

  const questionAnswers = questionBlocks.map(
    (_, index) => answerKeyLetters[index] ?? ANSWER_CHOICES[index] ?? "A",
  );

  const exampleAnswer = getExampleAnswer(questionAnswers);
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
    type: "listen-choose-picture",
    titleZh,
    titleEn,
    payloadPatch: {
      pictures,
      questions,
      example,
    },
    summary: `Auto-filled ${questions.length} questions; example answer set to ${exampleAnswer}.`,
  };
}
