import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

type OptionOrder = "A" | "B" | "C" | "D" | "E" | "F";

type CanonicalOption = {
  zh: string;
  en: string;
  pinyin: string;
  order: OptionOrder;
};

type SentenceBlock = {
  sentenceZh: string;
  sentenceEn: string;
};

const EXAMPLE_HEADING_REGEX = /^example(?:\s+\d+)?\s*[:：]?$/i;
const QUESTION_HEADING_REGEX = /^question\s+\d+\s*[:：]?$/i;
const ANSWER_KEY_HEADING_REGEX = /^answer\s*key\s*[:：]?$/i;
const RESPONSE_OPTIONS_HEADING_REGEX =
  /^(?:response\s*options|选项)(?:\s*\([A-F]-[A-F]\))?\s*[:：]?\s*(.*)$/i;
const OPTION_LINE_REGEX = /^([A-F])(?:[\s.、:：-]+)(.+)$/i;
const ENGLISH_LINE_REGEX = /^english\s*[:：]\s*(.*)$/i;
const ANSWER_LINE_REGEX = /^answer\s*[:：]\s*(.+)$/i;
const EXAMPLE_ZH_INLINE_REGEX = /^(?:例如|例句|example)\s*[:：]\s*(.*)$/i;

const SENTENCE_ZH_LABEL_REGEX =
  /^(?:sentence\s*\((?:chinese|中文)\)|sentence\s*(?:chinese|zh)|句子(?:\s*[（(](?:中文|chinese|zh)[)）])?)\s*[:：]?\s*(.*)$/i;
const SENTENCE_EN_LABEL_REGEX =
  /^(?:sentence\s*\((?:english|英文)\)|sentence\s*(?:english|en)|句子(?:\s*[（(](?:英文|english|en)[)）])?)\s*[:：]?\s*(.*)$/i;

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

function parseOptionOrder(raw: string): OptionOrder | undefined {
  const order = raw.match(/\b([A-F])\b/i)?.[1]?.toUpperCase();
  return order === "A" ||
    order === "B" ||
    order === "C" ||
    order === "D" ||
    order === "E" ||
    order === "F"
    ? order
    : undefined;
}

function parseTitles(lines: string[]) {
  const firstBlockIndex = lines.findIndex((line) => {
    const trimmed = line.trim();
    return (
      RESPONSE_OPTIONS_HEADING_REGEX.test(trimmed) ||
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
      "Unable to parse title lines. Add Chinese and English title lines before Response Options/Example blocks.",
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

function toSortedOptions(optionsByOrder: Map<OptionOrder, CanonicalOption>) {
  return Array.from(optionsByOrder.values()).sort((a, b) =>
    a.order.localeCompare(b.order),
  );
}

function upsertOption(
  optionsByOrder: Map<OptionOrder, CanonicalOption>,
  nextOption: { order: OptionOrder; zh: string; en?: string },
) {
  const zh = nextOption.zh.trim();
  if (!zh) {
    return;
  }

  const existing = optionsByOrder.get(nextOption.order);
  const existingEn = existing?.en?.trim() ?? "";
  const candidateEn = nextOption.en?.trim() ?? "";

  optionsByOrder.set(nextOption.order, {
    order: nextOption.order,
    zh,
    en: candidateEn || existingEn || zh,
    pinyin: toPinyin(zh),
  });
}

function parseResponseOptions(lines: string[]) {
  const headingIndex = lines.findIndex((line) =>
    RESPONSE_OPTIONS_HEADING_REGEX.test(line.trim()),
  );
  if (headingIndex < 0) {
    throw new Error("Response Options section is missing.");
  }

  const optionsByOrder = new Map<OptionOrder, CanonicalOption>();
  let currentOption: { order: OptionOrder; zh: string; en: string } | null =
    null;

  const flushCurrent = () => {
    if (!currentOption) {
      return;
    }

    upsertOption(optionsByOrder, {
      order: currentOption.order,
      zh: currentOption.zh,
      en: currentOption.en,
    });
    currentOption = null;
  };

  const inlineOptions =
    lines[headingIndex]?.trim().match(RESPONSE_OPTIONS_HEADING_REGEX)?.[1] ??
    "";
  if (inlineOptions.trim()) {
    const inlineMatch = inlineOptions.trim().match(OPTION_LINE_REGEX);
    if (inlineMatch) {
      const order = parseOptionOrder(inlineMatch[1] ?? "");
      const text = (inlineMatch[2] ?? "").trim();
      if (order && text) {
        currentOption = {
          order,
          zh: text,
          en: text,
        };
      }
    }
  }

  for (let index = headingIndex + 1; index < lines.length; index += 1) {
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

    const optionMatch = current.match(OPTION_LINE_REGEX);
    if (optionMatch) {
      flushCurrent();
      const order = parseOptionOrder(optionMatch[1] ?? "");
      const text = (optionMatch[2] ?? "").trim();
      if (order && text) {
        currentOption = {
          order,
          zh: text,
          en: text,
        };
      }
      continue;
    }

    const englishMatch = current.match(ENGLISH_LINE_REGEX);
    if (englishMatch && currentOption) {
      const english = (englishMatch[1] ?? "").trim();
      if (english) {
        currentOption.en = english;
      }
      continue;
    }

    if (currentOption) {
      currentOption.zh = `${currentOption.zh}\n${current}`;
    }
  }

  flushCurrent();

  const options = toSortedOptions(optionsByOrder);
  if (options.length < 2) {
    throw new Error("Response Options must include at least 2 entries.");
  }

  return optionsByOrder;
}

function parseExampleBlock(
  lines: string[],
  optionsByOrder: Map<OptionOrder, CanonicalOption>,
) {
  const exampleIndex = lines.findIndex((line) =>
    EXAMPLE_HEADING_REGEX.test(line.trim()),
  );
  if (exampleIndex < 0) {
    throw new Error("Example block is missing.");
  }

  const sentenceZhLines: string[] = [];
  const sentenceEnLines: string[] = [];
  let mode: "none" | "sentenceZh" | "sentenceEn" = "none";
  let answerOrder: OptionOrder | undefined;
  let lastLeadingOrder: OptionOrder | undefined;

  for (let index = exampleIndex + 1; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";

    if (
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
      answerOrder = parseOptionOrder(answerMatch[1] ?? "");
      continue;
    }

    const sentenceZhMatch = current.match(SENTENCE_ZH_LABEL_REGEX);
    if (sentenceZhMatch) {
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

    const optionLikeMatch = current.match(OPTION_LINE_REGEX);
    if (optionLikeMatch) {
      const leadingOrder = parseOptionOrder(optionLikeMatch[1] ?? "");
      const text = (optionLikeMatch[2] ?? "").trim();
      if (leadingOrder && text) {
        lastLeadingOrder = leadingOrder;
        sentenceZhLines.push(text);
        upsertOption(optionsByOrder, {
          order: leadingOrder,
          zh: text,
        });
        mode = "sentenceZh";
        continue;
      }
    }

    const englishMatch = current.match(ENGLISH_LINE_REGEX);
    if (englishMatch) {
      const english = (englishMatch[1] ?? "").trim();
      if (english) {
        sentenceEnLines.push(english);
        if (lastLeadingOrder) {
          const existing = optionsByOrder.get(lastLeadingOrder);
          if (existing) {
            upsertOption(optionsByOrder, {
              order: lastLeadingOrder,
              zh: existing.zh,
              en: english,
            });
          }
        }
      }
      mode = "sentenceEn";
      continue;
    }

    const exampleInlineMatch = current.match(EXAMPLE_ZH_INLINE_REGEX);
    if (exampleInlineMatch) {
      mode = "sentenceZh";
      const inlineValue = (exampleInlineMatch[1] ?? "").trim();
      if (inlineValue) {
        sentenceZhLines.push(inlineValue);
      }
      continue;
    }

    if (mode === "none") {
      sentenceZhLines.push(current);
      mode = "sentenceZh";
      continue;
    }

    if (mode === "sentenceZh") {
      sentenceZhLines.push(current);
    } else if (mode === "sentenceEn") {
      sentenceEnLines.push(current);
    }
  }

  const sentenceZh = normalizeMultilineText(sentenceZhLines.join("\n"));
  const sentenceEn = normalizeMultilineText(sentenceEnLines.join("\n"));

  if (!sentenceZh || !sentenceEn) {
    throw new Error(
      "Example must include sentence Chinese and English content.",
    );
  }

  return {
    sentenceZh,
    sentenceEn,
    answerOrder,
  };
}

function collectSentenceBlock(lines: string[], startIndex: number) {
  const sentenceZhLines: string[] = [];
  const sentenceEnLines: string[] = [];
  let mode: "none" | "sentenceZh" | "sentenceEn" = "none";
  let index = startIndex;

  for (; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";

    if (
      QUESTION_HEADING_REGEX.test(current) ||
      ANSWER_KEY_HEADING_REGEX.test(current)
    ) {
      break;
    }

    if (!current) {
      continue;
    }

    const sentenceZhMatch = current.match(SENTENCE_ZH_LABEL_REGEX);
    if (sentenceZhMatch) {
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

    if (mode === "none") {
      sentenceZhLines.push(current);
      mode = "sentenceZh";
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
    } satisfies SentenceBlock,
    nextIndex: index,
  };
}

function parseQuestionBlocks(lines: string[]) {
  const blocks: SentenceBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!QUESTION_HEADING_REGEX.test(current)) {
      continue;
    }

    const { block, nextIndex } = collectSentenceBlock(lines, index + 1);
    if (!block.sentenceZh || !block.sentenceEn) {
      throw new Error(
        `Question block near \"${current}\" is incomplete. Include sentence Chinese and English lines.`,
      );
    }

    blocks.push(block);
    index = Math.max(index, nextIndex - 1);
  }

  if (blocks.length === 0) {
    throw new Error("No question blocks found. Add lines like 'Question 21:'.");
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
  ) as OptionOrder[];

  if (orders.length === 0) {
    throw new Error("Could not parse Answer Key letters. Use A-F values.");
  }

  return orders;
}

function toQuestionPayload(
  block: SentenceBlock,
  index: number,
  answerOrder: OptionOrder,
) {
  return {
    zh: block.sentenceZh,
    en: block.sentenceEn,
    pinyin: toPinyin(block.sentenceZh.replace(/\n+/g, " ")),
    order: index + 1,
    answer: answerOrder,
  };
}

export function parseMatchSentencesAutoFill(
  input: string,
): ExerciseAutoFillResult {
  const normalizedInput = normalizeLineBreaks(input).trim();
  if (!normalizedInput) {
    throw new Error("Paste text is empty.");
  }

  const lines = normalizedInput.split("\n");
  const { titleZh, titleEn } = parseTitles(lines);
  const optionsByOrder = parseResponseOptions(lines);
  const exampleBlock = parseExampleBlock(lines, optionsByOrder);
  const questionBlocks = parseQuestionBlocks(lines);
  const answerOrders = parseAnswerKey(lines);

  const options = toSortedOptions(optionsByOrder);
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

    if (!optionsByOrder.has(order)) {
      throw new Error(
        `Answer key value '${order}' at question ${index + 1} is not in Response Options.`,
      );
    }

    return toQuestionPayload(block, index, order);
  });

  const exampleOrder = exampleBlock.answerOrder ?? answerOrders[0];
  if (!exampleOrder || !optionsByOrder.has(exampleOrder)) {
    throw new Error(
      "Example answer could not be resolved from Response Options.",
    );
  }

  const example = {
    ...toQuestionPayload(
      {
        sentenceZh: exampleBlock.sentenceZh,
        sentenceEn: exampleBlock.sentenceEn,
      },
      0,
      exampleOrder,
    ),
    order: 0,
    options,
  };

  return {
    type: "match-sentences",
    titleZh,
    titleEn,
    payloadPatch: {
      options,
      questions,
      example,
    },
    summary: `Auto-filled ${questions.length} match-sentences items with response options and example.`,
  };
}
