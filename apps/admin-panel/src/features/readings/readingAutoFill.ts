import { toPinyin } from "@/features/content/shared/helpers";
import type { CreateReadingsValues } from "./schemas";

type ReadingLineDraft = {
  narrator: string;
  textZh: string;
  textEn: string;
};

type ReadingSectionDraft = {
  titleZh: string;
  titleEn: string;
  lines: ReadingLineDraft[];
};

const SECTION_HEADER_REGEX = /^课文\s*([0-9]+)?$/;

function normalizeLineBreaks(input: string) {
  return input.replace(/\r\n?/g, "\n");
}

function parseSectionHeader(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const match = trimmed.match(SECTION_HEADER_REGEX);
  if (match) {
    const numberPart = match[1]?.trim();
    return numberPart ? `课文 ${numberPart}` : "课文";
  }

  if (trimmed.startsWith("课文") && trimmed.length <= 24) {
    return trimmed.replace(/\s+/g, " ");
  }

  return null;
}

function parseDialogueLine(line: string): ReadingLineDraft | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const colonIndex = trimmed.search(/[:：]/);
  if (colonIndex <= 0) {
    return {
      narrator: "",
      textZh: trimmed,
      textEn: "",
    };
  }

  const narrator = trimmed.slice(0, colonIndex).trim();
  const textZh = trimmed.slice(colonIndex + 1).trim();

  if (!textZh) return null;

  return {
    narrator,
    textZh,
    textEn: "",
  };
}

function containsChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function containsEnglishLetters(text: string) {
  return /[A-Za-z]/.test(text);
}

function parseSectionTitleEn(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  if (containsChinese(trimmed)) return null;
  if (!containsEnglishLetters(trimmed)) return null;
  if (trimmed.search(/[:：]/) >= 0) return null;

  return trimmed.replace(/\s+/g, " ");
}

function splitDialogueLine(rawLine: string) {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  const colonIndex = trimmed.search(/[:：]/);
  if (colonIndex <= 0) {
    return {
      narrator: "",
      text: trimmed,
    };
  }

  const narrator = trimmed.slice(0, colonIndex).trim();
  const text = trimmed.slice(colonIndex + 1).trim();
  if (!text) return null;

  return {
    narrator,
    text,
  };
}

export function parseReadingPasteText(input: string): ReadingSectionDraft[] {
  const normalized = normalizeLineBreaks(input);
  const lines = normalized.split("\n");
  const sections: ReadingSectionDraft[] = [];
  let currentSection: ReadingSectionDraft | null = null;
  let lastDialogueLine: ReadingLineDraft | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const sectionHeader = parseSectionHeader(line);
    if (sectionHeader) {
      currentSection = {
        titleZh: sectionHeader,
        titleEn: "",
        lines: [],
      };
      sections.push(currentSection);
      lastDialogueLine = null;
      continue;
    }

    if (
      currentSection &&
      currentSection.lines.length === 0 &&
      !currentSection.titleEn.trim()
    ) {
      const sectionTitleEn = parseSectionTitleEn(line);
      if (sectionTitleEn) {
        currentSection.titleEn = sectionTitleEn;
        continue;
      }
    }

    const splitLine = splitDialogueLine(line);
    if (!splitLine) continue;

    const lineHasChinese = containsChinese(line);

    if (
      !lineHasChinese &&
      lastDialogueLine &&
      !lastDialogueLine.textEn.trim()
    ) {
      lastDialogueLine.textEn = splitLine.text;
      continue;
    }

    const parsedLine = parseDialogueLine(line);
    if (!parsedLine || !containsChinese(parsedLine.textZh)) continue;

    if (!currentSection) {
      currentSection = {
        titleZh: `课文 ${sections.length + 1}`,
        titleEn: "",
        lines: [],
      };
      sections.push(currentSection);
    }

    currentSection.lines.push(parsedLine);
    lastDialogueLine = parsedLine;
  }

  return sections.filter((section) => section.lines.length > 0);
}

export function buildReadingItemsFromPaste(
  input: string,
): CreateReadingsValues["items"] {
  const sections = parseReadingPasteText(input);

  return sections.map((section, sectionIndex) => ({
    titleZh: section.titleZh,
    titleEn: section.titleEn,
    titlePinyin: toPinyin(section.titleZh),
    listeningUrl: "",
    order: sectionIndex + 1,
    content: section.lines.map((line, lineIndex) => ({
      narrator: line.narrator,
      textZh: line.textZh,
      textEn: line.textEn,
      textPinyin: toPinyin(line.textZh),
      textAudio: "",
      order: lineIndex + 1,
    })),
  }));
}

export function countMissingDraftFields(values: CreateReadingsValues) {
  let missingTitleEn = 0;
  let missingTitlePinyin = 0;
  let missingTextEn = 0;
  let missingTextPinyin = 0;

  for (const item of values.items) {
    if (!item.titleEn.trim()) missingTitleEn += 1;
    if (!item.titlePinyin.trim()) missingTitlePinyin += 1;

    for (const block of item.content) {
      if (!block.textEn.trim()) missingTextEn += 1;
      if (!block.textPinyin.trim()) missingTextPinyin += 1;
    }
  }

  return {
    missingTitleEn,
    missingTitlePinyin,
    missingTextEn,
    missingTextPinyin,
    totalMissing:
      missingTitleEn + missingTitlePinyin + missingTextEn + missingTextPinyin,
  };
}
