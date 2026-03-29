import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

type CanonicalOption = {
  zh: string;
  en: string;
  pinyin: string;
  order: "A" | "B" | "C";
};

type ChooseOptionsBlock = {
  chineseText: string;
  englishText: string;
  options: CanonicalOption[];
  answer?: "A" | "B" | "C";
};

const EXAMPLE_HEADING_REGEX = /^example(?:\s+\d+)?\s*[:：]?$/i;
const QUESTION_HEADING_REGEX = /^question\s+\d+\s*[:：]?$/i;
const ANSWER_KEY_HEADING_REGEX = /^answer\s*key\s*[:：]?$/i;
const CHINESE_LABEL_REGEX = /^(?:chinese|中文)\s*[:：]?\s*(.*)$/i;
const ENGLISH_LABEL_REGEX = /^(?:english|英文)\s*[:：]?\s*(.*)$/i;
const OPTIONS_LABEL_REGEX = /^(?:options|选项)\s*[:：]?\s*(.*)$/i;
const ANSWER_LINE_REGEX = /^answer\s*[:：]\s*(.+)$/i;
const OPTION_LINE_REGEX = /^([A-C])(?:[\s.、:：-]+)(.+)$/i;
const CHINESE_QUESTION_LINE_REGEX = /^(?:问|问题)\s*[:：]\s*(.+)$/;
const ENGLISH_QUESTION_LINE_REGEX = /^question\s*[:：]\s*(.+)$/i;
const CHINESE_BARE_QUESTION_LINE_REGEX = /^(?:问|问题)\s*[:：]?$/;
const ENGLISH_BARE_QUESTION_LINE_REGEX = /^question\s*[:：]?$/i;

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
        !OPTIONS_LABEL_REGEX.test(line),
    );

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

function parseOptionAnswer(value: string): "A" | "B" | "C" | undefined {
  const letter = value.match(/\b([A-C])\b/i)?.[1]?.toUpperCase();
  return letter === "A" || letter === "B" || letter === "C"
    ? letter
    : undefined;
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

function parseOptionLine(line: string): CanonicalOption | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  const matched = trimmed.match(OPTION_LINE_REGEX);
  if (!matched) {
    return null;
  }

  const order = (matched[1] ?? "").toUpperCase();
  const rest = (matched[2] ?? "").trim();
  if (!rest || (order !== "A" && order !== "B" && order !== "C")) {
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
    order: order as "A" | "B" | "C",
  };
}

function normalizeOptions(lines: string[]) {
  const parsed = lines
    .map((line) => parseOptionLine(line))
    .filter((option): option is CanonicalOption => option !== null);

  const uniqueByOrder = new Map<"A" | "B" | "C", CanonicalOption>();
  for (const option of parsed) {
    if (!uniqueByOrder.has(option.order)) {
      uniqueByOrder.set(option.order, option);
    }
  }

  return Array.from(uniqueByOrder.values()).slice(0, 3);
}

function extractChineseQuestion(chineseText: string) {
  const lines = chineseText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const match = line.match(CHINESE_QUESTION_LINE_REGEX);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
  }

  return lines[lines.length - 1] ?? "";
}

function extractEnglishQuestion(englishText: string) {
  const lines = englishText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const match = line.match(ENGLISH_QUESTION_LINE_REGEX);
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
  }

  return lines[lines.length - 1] ?? "";
}

function splitChinesePassageAndQuestion(chineseText: string) {
  const lines = chineseText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const passageLines: string[] = [];
  let question = "";
  let expectQuestionOnNextLine = false;

  for (const line of lines) {
    if (expectQuestionOnNextLine) {
      question = line;
      expectQuestionOnNextLine = false;
      continue;
    }

    const inlineQuestion = line.match(CHINESE_QUESTION_LINE_REGEX);
    if (inlineQuestion) {
      question = inlineQuestion[1]?.trim() ?? "";
      if (!question) {
        expectQuestionOnNextLine = true;
      }
      continue;
    }

    if (CHINESE_BARE_QUESTION_LINE_REGEX.test(line)) {
      expectQuestionOnNextLine = true;
      continue;
    }

    passageLines.push(line);
  }

  if (!question) {
    question = extractChineseQuestion(chineseText);
    if (passageLines.length > 1) {
      passageLines.pop();
    } else {
      passageLines.length = 0;
    }
  }

  return {
    passage: normalizeMultilineText(passageLines.join("\n")),
    question: question.trim(),
  };
}

function splitEnglishPassageAndQuestion(englishText: string) {
  const lines = englishText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const passageLines: string[] = [];
  let question = "";
  let expectQuestionOnNextLine = false;

  for (const line of lines) {
    if (expectQuestionOnNextLine) {
      question = line;
      expectQuestionOnNextLine = false;
      continue;
    }

    const inlineQuestion = line.match(ENGLISH_QUESTION_LINE_REGEX);
    if (inlineQuestion) {
      question = inlineQuestion[1]?.trim() ?? "";
      if (!question) {
        expectQuestionOnNextLine = true;
      }
      continue;
    }

    if (ENGLISH_BARE_QUESTION_LINE_REGEX.test(line)) {
      expectQuestionOnNextLine = true;
      continue;
    }

    passageLines.push(line);
  }

  if (!question) {
    question = extractEnglishQuestion(englishText);
    if (passageLines.length > 1) {
      passageLines.pop();
    } else {
      passageLines.length = 0;
    }
  }

  return {
    passage: normalizeMultilineText(passageLines.join("\n")),
    question: question.trim(),
  };
}

function collectChooseOptionsBlock(lines: string[], startIndex: number) {
  const chineseLines: string[] = [];
  const englishLines: string[] = [];
  const optionLines: string[] = [];
  let mode: "none" | "chinese" | "english" | "options" = "none";
  let answer: "A" | "B" | "C" | undefined;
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
      answer = parseOptionAnswer(answerMatch[1] ?? "");
      continue;
    }

    const zhMatch = current.match(CHINESE_LABEL_REGEX);
    if (zhMatch) {
      mode = "chinese";
      const inline = zhMatch[1]?.trim() ?? "";
      if (inline) {
        chineseLines.push(inline);
      }
      continue;
    }

    const enMatch = current.match(ENGLISH_LABEL_REGEX);
    if (enMatch) {
      mode = "english";
      const inline = enMatch[1]?.trim() ?? "";
      if (inline) {
        englishLines.push(inline);
      }
      continue;
    }

    const optionsMatch = current.match(OPTIONS_LABEL_REGEX);
    if (optionsMatch) {
      mode = "options";
      const inline = optionsMatch[1]?.trim() ?? "";
      if (inline) {
        optionLines.push(inline);
      }
      continue;
    }

    if (mode === "chinese") {
      chineseLines.push(current);
    } else if (mode === "english") {
      englishLines.push(current);
    } else if (mode === "options") {
      optionLines.push(current);
    }
  }

  const chineseText = normalizeMultilineText(chineseLines.join("\n"));
  const englishText = normalizeMultilineText(englishLines.join("\n"));
  const options = normalizeOptions(optionLines);

  return {
    block: {
      chineseText,
      englishText,
      options,
      answer,
    } satisfies ChooseOptionsBlock,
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

  const { block } = collectChooseOptionsBlock(lines, exampleIndex + 1);

  if (!block.chineseText || !block.englishText) {
    throw new Error(
      "Example must include Chinese and English dialogue/question content.",
    );
  }

  if (block.options.length < 2) {
    throw new Error("Example options are incomplete. Add at least 2 options.");
  }

  return block;
}

function parseQuestionBlocks(lines: string[]) {
  const blocks: ChooseOptionsBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!QUESTION_HEADING_REGEX.test(current)) {
      continue;
    }

    const { block, nextIndex } = collectChooseOptionsBlock(lines, index + 1);

    if (!block.chineseText || !block.englishText) {
      throw new Error(
        `Question block near "${current}" is incomplete. Add Chinese and English dialogue/question content.`,
      );
    }

    if (block.options.length < 2) {
      throw new Error(
        `Question block near "${current}" must include at least 2 options (A-C).`,
      );
    }

    blocks.push(block);
    index = Math.max(index, nextIndex - 1);
  }

  if (blocks.length === 0) {
    throw new Error("No question blocks found. Add lines like 'Question 11:'.");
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

  const answers = (answerKeyText.match(/\b[A-C]\b/gi) ?? []).map((value) =>
    value.toUpperCase(),
  ) as Array<"A" | "B" | "C">;

  if (answers.length === 0) {
    throw new Error("Could not parse Answer Key letters. Use A/B/C.");
  }

  return answers;
}

function toQuestionPayload(
  block: ChooseOptionsBlock,
  index: number,
  answer: "A" | "B" | "C",
) {
  const chineseSplit = splitChinesePassageAndQuestion(block.chineseText);
  const englishSplit = splitEnglishPassageAndQuestion(block.englishText);

  const questionZh =
    chineseSplit.question ||
    chineseSplit.passage ||
    englishSplit.question ||
    englishSplit.passage;
  const questionEn =
    englishSplit.question ||
    englishSplit.passage ||
    chineseSplit.question ||
    chineseSplit.passage;
  const passageZh = chineseSplit.passage || chineseSplit.question;
  const passageEn = englishSplit.passage || englishSplit.question;

  return {
    passageZh,
    passageEn,
    passagePinyin: toPinyin(passageZh.replace(/\n+/g, " ")),
    zh: questionZh,
    en: questionEn,
    pinyin: toPinyin(questionZh.replace(/\n+/g, " ")),
    order: index + 1,
    options: block.options,
    answer,
  };
}

export function parseListenChooseOptionsAutoFill(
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
  const answerKey = parseAnswerKey(lines);

  if (answerKey.length < questionBlocks.length) {
    throw new Error(
      `Answer key has ${answerKey.length} values but ${questionBlocks.length} questions were parsed.`,
    );
  }

  const questions = questionBlocks.map((block, index) => {
    const fallbackAnswer = block.options[0]?.order ?? "A";
    return toQuestionPayload(block, index, answerKey[index] ?? fallbackAnswer);
  });

  const exampleAnswer =
    exampleBlock.answer ?? exampleBlock.options[0]?.order ?? "A";

  const example = {
    ...toQuestionPayload(exampleBlock, 0, exampleAnswer),
    order: 0,
  };

  return {
    type: "listen-choose-options",
    titleZh,
    titleEn,
    payloadPatch: {
      questions,
      example,
    },
    summary: `Auto-filled ${questions.length} choose-options questions with passage/question fields, options, and answer key mapping.`,
  };
}
