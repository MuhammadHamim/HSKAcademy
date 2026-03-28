import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

type CanonicalOption = {
  zh: string;
  en: string;
  pinyin: string;
  order: "A" | "B" | "C" | "D" | "E" | "F";
};

type FillBlankBlock = {
  sentenceZh: string;
  sentenceEn: string;
  answerOrder?: "A" | "B" | "C" | "D" | "E" | "F";
};

const EXAMPLE_HEADING_REGEX = /^example(?:\s+\d+)?\s*[:：]?$/i;
const QUESTION_HEADING_REGEX = /^question\s+\d+\s*[:：]?$/i;
const ANSWER_KEY_HEADING_REGEX = /^answer\s*key\s*[:：]?$/i;
const WORD_BANK_HEADING_REGEX =
  /^(?:word\s*bank|词语库|词库)\s*[:：]?\s*(.*)$/i;

const SENTENCE_ZH_LABEL_REGEX =
  /^(?:sentence\s*\((?:chinese|中文)\)|sentence\s*(?:chinese|zh)|句子(?:\s*[（(](?:中文|chinese|zh)[)）])?)\s*[:：]?\s*(.*)$/i;
const SENTENCE_EN_LABEL_REGEX =
  /^(?:sentence\s*\((?:english|英文)\)|sentence\s*(?:english|en)|句子(?:\s*[（(](?:英文|english|en)[)）])?)\s*[:：]?\s*(.*)$/i;
const ANSWER_LINE_REGEX = /^answer\s*[:：]\s*(.+)$/i;

const WORD_BANK_LINE_REGEX = /^([A-F])(?:[\s.、:：-]+)(.+)$/i;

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

function splitOptionText(rawText: string) {
  const normalized = rawText.trim();
  if (!normalized) {
    return { zh: "", en: "" };
  }

  const splitBySpacedDash = normalized.split(/\s[-–—]\s/, 2);
  if (splitBySpacedDash.length === 2) {
    const zh = splitBySpacedDash[0]?.trim() ?? "";
    const en = splitBySpacedDash[1]?.trim() ?? "";
    return {
      zh,
      en: en || zh,
    };
  }

  return {
    zh: normalized,
    en: normalized,
  };
}

function parseOptionOrder(
  raw: string,
): "A" | "B" | "C" | "D" | "E" | "F" | undefined {
  const order = raw.match(/\b([A-F])\b/i)?.[1]?.toUpperCase();
  if (
    order === "A" ||
    order === "B" ||
    order === "C" ||
    order === "D" ||
    order === "E" ||
    order === "F"
  ) {
    return order;
  }
  return undefined;
}

function parseWordBankLine(line: string): CanonicalOption | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  const matched = trimmed.match(WORD_BANK_LINE_REGEX);
  if (!matched) {
    return null;
  }

  const order = parseOptionOrder(matched[1] ?? "");
  const rest = (matched[2] ?? "").trim();

  if (!order || !rest) {
    return null;
  }

  const { zh, en } = splitOptionText(rest);
  if (!zh) {
    return null;
  }

  return {
    zh,
    en: en || zh,
    pinyin: toPinyin(zh),
    order,
  };
}

function parseTitles(lines: string[]) {
  const firstBlockIndex = lines.findIndex((line) => {
    const trimmed = line.trim();
    return (
      WORD_BANK_HEADING_REGEX.test(trimmed) ||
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
        !SENTENCE_ZH_LABEL_REGEX.test(line) &&
        !SENTENCE_EN_LABEL_REGEX.test(line),
    );

  if (headingCandidates.length < 2) {
    throw new Error(
      "Unable to parse title lines. Add Chinese and English title lines before Word Bank/Example blocks.",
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

function parseWordBank(lines: string[]) {
  const bankIndex = lines.findIndex((line) =>
    WORD_BANK_HEADING_REGEX.test(line.trim()),
  );
  if (bankIndex < 0) {
    throw new Error("Word Bank section is missing.");
  }

  const firstBankLine = lines[bankIndex]?.trim() ?? "";
  const inlineWordBank =
    firstBankLine.match(WORD_BANK_HEADING_REGEX)?.[1] ?? "";

  const options: CanonicalOption[] = [];
  const seen = new Set<string>();

  if (inlineWordBank.trim()) {
    const option = parseWordBankLine(inlineWordBank.trim());
    if (option && !seen.has(option.order)) {
      options.push(option);
      seen.add(option.order);
    }
  }

  for (let index = bankIndex + 1; index < lines.length; index += 1) {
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

    const option = parseWordBankLine(current);
    if (!option) {
      continue;
    }

    if (!seen.has(option.order)) {
      options.push(option);
      seen.add(option.order);
    }
  }

  if (options.length < 1) {
    throw new Error("Word Bank must include at least one option (A-F).\n");
  }

  return options.sort((a, b) => a.order.localeCompare(b.order));
}

function parseAnswerOrderFromText(
  value: string,
  wordBankMap: Map<string, CanonicalOption>,
) {
  const byOrder = parseOptionOrder(value);
  if (byOrder) {
    return byOrder;
  }

  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }

  for (const [order, option] of wordBankMap.entries()) {
    if (normalized.includes(option.zh) || normalized.includes(option.en)) {
      return parseOptionOrder(order);
    }
  }

  return undefined;
}

function collectFillBlankBlock(
  lines: string[],
  startIndex: number,
  wordBankMap: Map<string, CanonicalOption>,
) {
  const sentenceZhLines: string[] = [];
  const sentenceEnLines: string[] = [];
  let mode: "none" | "sentenceZh" | "sentenceEn" = "none";
  let answerOrder: "A" | "B" | "C" | "D" | "E" | "F" | undefined;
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
      answerOrder = parseAnswerOrderFromText(answerMatch[1] ?? "", wordBankMap);
      continue;
    }

    const zhMatch = current.match(SENTENCE_ZH_LABEL_REGEX);
    if (zhMatch) {
      mode = "sentenceZh";
      const inlineValue = zhMatch[1]?.trim() ?? "";
      if (inlineValue) {
        sentenceZhLines.push(inlineValue);
      }
      continue;
    }

    const enMatch = current.match(SENTENCE_EN_LABEL_REGEX);
    if (enMatch) {
      mode = "sentenceEn";
      const inlineValue = enMatch[1]?.trim() ?? "";
      if (inlineValue) {
        sentenceEnLines.push(inlineValue);
      }
      continue;
    }

    if (mode === "sentenceZh") {
      sentenceZhLines.push(current);
    } else if (mode === "sentenceEn") {
      sentenceEnLines.push(current);
    }
  }

  return {
    block: {
      sentenceZh: normalizeMultilineText(sentenceZhLines.join("\n")),
      sentenceEn: normalizeMultilineText(sentenceEnLines.join("\n")),
      answerOrder,
    } satisfies FillBlankBlock,
    nextIndex: index,
  };
}

function parseExampleBlock(
  lines: string[],
  wordBankMap: Map<string, CanonicalOption>,
) {
  const exampleIndex = lines.findIndex((line) =>
    EXAMPLE_HEADING_REGEX.test(line.trim()),
  );
  if (exampleIndex < 0) {
    throw new Error("Example block is missing.");
  }

  const { block } = collectFillBlankBlock(lines, exampleIndex + 1, wordBankMap);
  if (!block.sentenceZh || !block.sentenceEn) {
    throw new Error(
      "Example must include sentence Chinese and English fields.",
    );
  }

  return block;
}

function parseQuestionBlocks(
  lines: string[],
  wordBankMap: Map<string, CanonicalOption>,
) {
  const blocks: FillBlankBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!QUESTION_HEADING_REGEX.test(current)) {
      continue;
    }

    const { block, nextIndex } = collectFillBlankBlock(
      lines,
      index + 1,
      wordBankMap,
    );

    if (!block.sentenceZh || !block.sentenceEn) {
      throw new Error(
        `Question block near "${current}" is incomplete. Include sentence Chinese and English fields.`,
      );
    }

    blocks.push(block);
    index = Math.max(index, nextIndex - 1);
  }

  if (blocks.length === 0) {
    throw new Error("No question blocks found. Add lines like 'Question 26:'.");
  }

  return blocks;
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

  const orders = (answerKeyText.match(/\b[A-F]\b/gi) ?? []).map((value) =>
    value.toUpperCase(),
  ) as Array<"A" | "B" | "C" | "D" | "E" | "F">;

  if (orders.length === 0) {
    throw new Error("Could not parse Answer Key letters. Use A-F values.");
  }

  return orders;
}

function toQuestionPayload(
  block: FillBlankBlock,
  index: number,
  answerOrder: "A" | "B" | "C" | "D" | "E" | "F",
) {
  return {
    zh: block.sentenceZh,
    en: block.sentenceEn,
    pinyin: toPinyin(block.sentenceZh.replace(/\n+/g, " ")),
    order: index + 1,
    answer: answerOrder,
  };
}

export function parseFillTheBlanksAutoFill(
  input: string,
): ExerciseAutoFillResult {
  const normalizedInput = normalizeLineBreaks(input).trim();
  if (!normalizedInput) {
    throw new Error("Paste text is empty.");
  }

  const lines = normalizedInput.split("\n");
  const { titleZh, titleEn } = parseTitles(lines);
  const options = parseWordBank(lines);
  const wordBankMap = new Map(options.map((option) => [option.order, option]));
  const exampleBlock = parseExampleBlock(lines, wordBankMap);
  const questionBlocks = parseQuestionBlocks(lines, wordBankMap);
  const answerOrders = parseAnswerKey(lines);

  if (answerOrders.length < questionBlocks.length) {
    throw new Error(
      `Answer key has ${answerOrders.length} values but ${questionBlocks.length} questions were parsed.`,
    );
  }

  const questions = questionBlocks.map((block, index) => {
    const order = answerOrders[index];
    if (!order) {
      throw new Error(`Missing answer key value at question ${index + 1}.`);
    }

    const option = wordBankMap.get(order);
    if (!option) {
      throw new Error(
        `Answer key value '${order ?? ""}' at question ${index + 1} is not in Word Bank.`,
      );
    }

    return toQuestionPayload(block, index, order);
  });

  const exampleOrder = exampleBlock.answerOrder ?? answerOrders[0];
  if (!exampleOrder) {
    throw new Error("Example answer could not be resolved from Word Bank.");
  }

  const exampleOption = wordBankMap.get(exampleOrder);
  if (!exampleOption) {
    throw new Error("Example answer could not be resolved from Word Bank.");
  }

  const example = {
    ...toQuestionPayload(exampleBlock, 0, exampleOrder),
    order: 0,
  };

  return {
    type: "fill-the-blanks",
    titleZh,
    titleEn,
    payloadPatch: {
      options,
      questions,
      example,
    },
    summary: `Auto-filled ${questions.length} fill-the-blanks items with word bank mapping and example.`,
  };
}
