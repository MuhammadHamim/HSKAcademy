import { toPinyin } from "@/features/content/shared/helpers";
import type { ExerciseAutoFillResult } from "./types";

type CanonicalOption = {
  zh: string;
  en: string;
  pinyin: string;
  order: "A" | "B" | "C";
};

type ChooseRightAnswersBlock = {
  passageZh: string;
  passageEn: string;
  passagePinyin: string;
  questionZh: string;
  questionEn: string;
  questionPinyin: string;
  options: CanonicalOption[];
  answer?: "A" | "B" | "C";
};

const EXAMPLE_HEADING_REGEX = /^example(?:\s+\d+)?\s*[:：]?$/i;
const QUESTION_HEADING_REGEX = /^question\s+\d+\s*[:：]?$/i;
const ANSWER_KEY_HEADING_REGEX = /^answer\s*key\s*[:：]?$/i;

const PASSAGE_ZH_LABEL_REGEX =
  /^(?:passage\s*\((?:chinese|中文)\)|passage\s*(?:chinese|zh)|短文(?:\s*[（(](?:中文|chinese|zh)[)）])?)\s*[:：]?\s*(.*)$/i;
const PASSAGE_EN_LABEL_REGEX =
  /^(?:passage\s*\((?:english|英文)\)|passage\s*(?:english|en)|短文(?:\s*[（(](?:英文|english|en)[)）])?)\s*[:：]?\s*(.*)$/i;
const PASSAGE_PINYIN_LABEL_REGEX =
  /^(?:passage\s*\((?:pinyin|拼音)\)|passage\s*pinyin|短文(?:\s*[（(](?:拼音|pinyin)[)）])?)\s*[:：]?\s*(.*)$/i;

const QUESTION_ZH_LABEL_REGEX =
  /^(?:question\s*\((?:chinese|中文)\)|question\s*(?:chinese|zh)|问题(?:\s*[（(](?:中文|chinese|zh)[)）])?)\s*[:：]?\s*(.*)$/i;
const QUESTION_EN_LABEL_REGEX =
  /^(?:question\s*\((?:english|英文)\)|question\s*(?:english|en)|问题(?:\s*[（(](?:英文|english|en)[)）])?)\s*[:：]?\s*(.*)$/i;
const QUESTION_PINYIN_LABEL_REGEX =
  /^(?:question\s*\((?:pinyin|拼音)\)|question\s*pinyin|问题(?:\s*[（(](?:拼音|pinyin)[)）])?)\s*[:：]?\s*(.*)$/i;

const OPTIONS_LABEL_REGEX = /^(?:options|选项)\s*[:：]?\s*(.*)$/i;
const ANSWER_LINE_REGEX = /^answer\s*[:：]\s*(.+)$/i;
const OPTION_LINE_REGEX = /^([A-C])(?:[\s.、:：-]+)(.+)$/i;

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
        !PASSAGE_ZH_LABEL_REGEX.test(line) &&
        !PASSAGE_EN_LABEL_REGEX.test(line) &&
        !PASSAGE_PINYIN_LABEL_REGEX.test(line) &&
        !QUESTION_ZH_LABEL_REGEX.test(line) &&
        !QUESTION_EN_LABEL_REGEX.test(line) &&
        !QUESTION_PINYIN_LABEL_REGEX.test(line) &&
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

function collectChooseRightAnswersBlock(lines: string[], startIndex: number) {
  const passageZhLines: string[] = [];
  const passageEnLines: string[] = [];
  const passagePinyinLines: string[] = [];
  const questionZhLines: string[] = [];
  const questionEnLines: string[] = [];
  const questionPinyinLines: string[] = [];
  const optionLines: string[] = [];

  let mode:
    | "none"
    | "passageZh"
    | "passageEn"
    | "passagePinyin"
    | "questionZh"
    | "questionEn"
    | "questionPinyin"
    | "options" = "none";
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

    const passageZhMatch = current.match(PASSAGE_ZH_LABEL_REGEX);
    if (passageZhMatch) {
      mode = "passageZh";
      const inlineValue = passageZhMatch[1]?.trim() ?? "";
      if (inlineValue) {
        passageZhLines.push(inlineValue);
      }
      continue;
    }

    const passageEnMatch = current.match(PASSAGE_EN_LABEL_REGEX);
    if (passageEnMatch) {
      mode = "passageEn";
      const inlineValue = passageEnMatch[1]?.trim() ?? "";
      if (inlineValue) {
        passageEnLines.push(inlineValue);
      }
      continue;
    }

    const passagePinyinMatch = current.match(PASSAGE_PINYIN_LABEL_REGEX);
    if (passagePinyinMatch) {
      mode = "passagePinyin";
      const inlineValue = passagePinyinMatch[1]?.trim() ?? "";
      if (inlineValue) {
        passagePinyinLines.push(inlineValue);
      }
      continue;
    }

    const questionZhMatch = current.match(QUESTION_ZH_LABEL_REGEX);
    if (questionZhMatch) {
      mode = "questionZh";
      const inlineValue = stripQuestionPrefix(questionZhMatch[1]?.trim() ?? "");
      if (inlineValue) {
        questionZhLines.push(inlineValue);
      }
      continue;
    }

    const questionEnMatch = current.match(QUESTION_EN_LABEL_REGEX);
    if (questionEnMatch) {
      mode = "questionEn";
      const inlineValue = stripQuestionPrefix(questionEnMatch[1]?.trim() ?? "");
      if (inlineValue) {
        questionEnLines.push(inlineValue);
      }
      continue;
    }

    const questionPinyinMatch = current.match(QUESTION_PINYIN_LABEL_REGEX);
    if (questionPinyinMatch) {
      mode = "questionPinyin";
      const inlineValue = questionPinyinMatch[1]?.trim() ?? "";
      if (inlineValue) {
        questionPinyinLines.push(inlineValue);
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

    if (mode === "passageZh") {
      passageZhLines.push(current);
    } else if (mode === "passageEn") {
      passageEnLines.push(current);
    } else if (mode === "passagePinyin") {
      passagePinyinLines.push(current);
    } else if (mode === "questionZh") {
      questionZhLines.push(stripQuestionPrefix(current));
    } else if (mode === "questionEn") {
      questionEnLines.push(stripQuestionPrefix(current));
    } else if (mode === "questionPinyin") {
      questionPinyinLines.push(current);
    } else if (mode === "options") {
      optionLines.push(current);
    }
  }

  return {
    block: {
      passageZh: normalizeMultilineText(passageZhLines.join("\n")),
      passageEn: normalizeMultilineText(passageEnLines.join("\n")),
      passagePinyin: normalizeMultilineText(passagePinyinLines.join("\n")),
      questionZh: normalizeMultilineText(questionZhLines.join("\n")),
      questionEn: normalizeMultilineText(questionEnLines.join("\n")),
      questionPinyin: normalizeMultilineText(questionPinyinLines.join("\n")),
      options: normalizeOptions(optionLines),
      answer,
    } satisfies ChooseRightAnswersBlock,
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

  const { block } = collectChooseRightAnswersBlock(lines, exampleIndex + 1);
  if (
    !block.passageZh ||
    !block.passageEn ||
    !block.questionZh ||
    !block.questionEn
  ) {
    throw new Error(
      "Example must include passage/question Chinese and English content.",
    );
  }

  if (block.options.length < 2) {
    throw new Error("Example options are incomplete. Add at least 2 options.");
  }

  return block;
}

function parseQuestionBlocks(lines: string[]) {
  const blocks: ChooseRightAnswersBlock[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const current = lines[index]?.trim() ?? "";
    if (!QUESTION_HEADING_REGEX.test(current)) {
      continue;
    }

    const { block, nextIndex } = collectChooseRightAnswersBlock(
      lines,
      index + 1,
    );

    if (
      !block.passageZh ||
      !block.passageEn ||
      !block.questionZh ||
      !block.questionEn
    ) {
      throw new Error(
        `Question block near "${current}" is incomplete. Add passage and question Chinese/English content.`,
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
    throw new Error("No question blocks found. Add lines like 'Question 31:'.");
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
  block: ChooseRightAnswersBlock,
  index: number,
  answer: "A" | "B" | "C",
) {
  const passageZh = block.passageZh;
  const questionZh = block.questionZh;

  return {
    passageZh,
    passageEn: block.passageEn,
    passagePinyin:
      block.passagePinyin || toPinyin(passageZh.replace(/\n+/g, " ")),
    zh: questionZh,
    en: block.questionEn,
    questionPinyin:
      block.questionPinyin || toPinyin(questionZh.replace(/\n+/g, " ")),
    order: index + 1,
    options: block.options,
    answer,
  };
}

export function parseChooseRightAnswersAutoFill(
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
    const fallbackAnswer = block.answer ?? block.options[0]?.order ?? "A";
    return toQuestionPayload(block, index, answerKey[index] ?? fallbackAnswer);
  });

  const exampleAnswer =
    exampleBlock.answer ?? exampleBlock.options[0]?.order ?? "A";

  const example = {
    ...toQuestionPayload(exampleBlock, 0, exampleAnswer),
    order: 0,
  };

  return {
    type: "choose-right-answers",
    titleZh,
    titleEn,
    payloadPatch: {
      questions,
      example,
    },
    summary: `Auto-filled ${questions.length} choose-right-answers items with passage, options, and answer key mapping.`,
  };
}
