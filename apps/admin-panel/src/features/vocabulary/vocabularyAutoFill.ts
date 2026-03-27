import { toPinyin } from "@/features/content/shared/helpers";
import type { CreateVocabularyValues } from "./schemas";

type VocabularyDraft = {
  titleZh: string;
  titleEn: string;
  partsOfSpeech: string;
};

export type VocabularyParseIssue = {
  lineNumber: number;
  line: string;
  reason: string;
};

export type VocabularyParseResult = {
  items: VocabularyDraft[];
  invalidLines: VocabularyParseIssue[];
  totalNonEmptyLines: number;
};

type BuildVocabularyOptions = {
  defaultReading?: string;
};

function normalizeLineBreaks(input: string) {
  return input.replace(/\r\n?/g, "\n");
}

function containsChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function normalizeDashSeparators(line: string) {
  return line.replace(/[–—]/g, "-");
}

function parseVocabularyLine(line: string):
  | {
      item: VocabularyDraft;
    }
  | {
      reason: string;
    }
  | null {
  const normalized = normalizeDashSeparators(line)
    .replace(/^[-*•]\s*/, "")
    .trim();

  if (!normalized) return null;

  if (!normalized.includes("-")) {
    return {
      reason: "Missing separator. Use: 中文 - English - part of speech",
    };
  }

  const parts = normalized
    .split(/\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return {
      reason: "Needs at least Chinese and English segments",
    };
  }

  const titleZh = parts[0] ?? "";
  if (!titleZh || !containsChinese(titleZh)) {
    return {
      reason: "First segment must contain Chinese text",
    };
  }

  const titleEn =
    parts.length >= 3 ? parts.slice(1, -1).join(" - ") : (parts[1] ?? "");
  const partsOfSpeech = parts.length >= 3 ? (parts.at(-1) ?? "") : "";

  return {
    item: {
      titleZh: titleZh.trim(),
      titleEn: titleEn.trim(),
      partsOfSpeech: partsOfSpeech.trim(),
    },
  };
}

export function parseVocabularyPasteText(input: string) {
  return analyzeVocabularyPasteText(input).items;
}

export function analyzeVocabularyPasteText(
  input: string,
): VocabularyParseResult {
  const lines = normalizeLineBreaks(input).split("\n");
  const items: VocabularyDraft[] = [];
  const invalidLines: VocabularyParseIssue[] = [];
  let totalNonEmptyLines = 0;

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;

    totalNonEmptyLines += 1;

    const result = parseVocabularyLine(line);
    if (!result) return;

    if ("reason" in result) {
      invalidLines.push({
        lineNumber: index + 1,
        line,
        reason: result.reason,
      });
      return;
    }

    items.push(result.item);
  });

  return {
    items,
    invalidLines,
    totalNonEmptyLines,
  };
}

export function buildVocabularyItemsFromPaste(
  input: string,
  options?: BuildVocabularyOptions,
): CreateVocabularyValues["items"] {
  const drafts = analyzeVocabularyPasteText(input).items;

  return drafts.map((draft, index) => ({
    reading: options?.defaultReading ?? "",
    titleZh: draft.titleZh,
    pinyin: toPinyin(draft.titleZh),
    titleEn: draft.titleEn,
    partsOfSpeech: draft.partsOfSpeech || "Unknown",
    audioUrl: "",
    order: index + 1,
  }));
}
