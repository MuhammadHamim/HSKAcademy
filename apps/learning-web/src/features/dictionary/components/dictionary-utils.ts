import type { DictionaryMatchType } from "@repo/types";

const HANZI_CHARACTER_PATTERN = /[\u3400-\u9fff]/;
const TONE_DIGIT_PATTERN = /[1-5]/;

const TONE_MARKS: Record<string, [string, string, string, string]> = {
  a: ["\u0101", "\u00E1", "\u01CE", "\u00E0"],
  e: ["\u0113", "\u00E9", "\u011B", "\u00E8"],
  i: ["\u012B", "\u00ED", "\u01D0", "\u00EC"],
  o: ["\u014D", "\u00F3", "\u01D2", "\u00F2"],
  u: ["\u016B", "\u00FA", "\u01D4", "\u00F9"],
  v: ["\u01D6", "\u01D8", "\u01DA", "\u01DC"],
};

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function pickToneVowelIndex(syllable: string): number {
  const lower = syllable.toLowerCase();

  const aIndex = lower.indexOf("a");
  if (aIndex >= 0) {
    return aIndex;
  }

  const eIndex = lower.indexOf("e");
  if (eIndex >= 0) {
    return eIndex;
  }

  const ouIndex = lower.indexOf("ou");
  if (ouIndex >= 0) {
    return ouIndex;
  }

  for (let index = lower.length - 1; index >= 0; index -= 1) {
    const char = lower[index];
    if (char === "i" || char === "o" || char === "u" || char === "v") {
      return index;
    }
  }

  return -1;
}

function renderSyllableWithTone(rawSyllable: string): string {
  const sanitized = rawSyllable
    .toLowerCase()
    .replace(/u:/g, "v")
    .replace(/\u00FC/g, "v");

  if (!sanitized) {
    return "";
  }

  const toneMatch = sanitized.match(TONE_DIGIT_PATTERN);
  const tone = toneMatch ? Number(toneMatch[0]) : 5;
  const base = sanitized.replace(/[1-5]/g, "");

  if (!base) {
    return "";
  }

  if (tone <= 0 || tone >= 5) {
    return base.replace(/v/g, "\u00FC");
  }

  const toneIndex = pickToneVowelIndex(base);
  if (toneIndex < 0) {
    return base.replace(/v/g, "\u00FC");
  }

  const targetVowel = base[toneIndex];
  const replacements = TONE_MARKS[targetVowel as keyof typeof TONE_MARKS];

  if (!replacements) {
    return base.replace(/v/g, "\u00FC");
  }

  const marked =
    base.slice(0, toneIndex) +
    replacements[tone - 1] +
    base.slice(toneIndex + 1);

  return marked.replace(/v/g, "\u00FC");
}

export function formatPinyinWithTone(numberedPinyin: string): string {
  const normalized = normalizeWhitespace(numberedPinyin);

  if (!normalized) {
    return "";
  }

  return normalized
    .split(" ")
    .map((token) => renderSyllableWithTone(token))
    .join(" ")
    .trim();
}

export function splitToneSyllables(numberedPinyin: string): string[] {
  const normalized = normalizeWhitespace(numberedPinyin);

  if (!normalized) {
    return [];
  }

  return normalized
    .split(" ")
    .map((token) => renderSyllableWithTone(token))
    .filter((token) => token.length > 0);
}

export function extractHanziCharacters(value: string): string[] {
  return Array.from(value).filter((char) => HANZI_CHARACTER_PATTERN.test(char));
}

export function formatMatchType(matchType: DictionaryMatchType): string {
  switch (matchType) {
    case "exact-hanzi":
      return "Exact Hanzi";
    case "exact-pinyin":
      return "Exact Pinyin";
    case "tone-agnostic":
      return "Tone-free Pinyin";
    case "pinyin-initials":
      return "Pinyin Initials";
    case "partial-pinyin":
      return "Partial Pinyin";
    case "english-exact":
      return "Exact English";
    case "english-prefix":
      return "English Prefix";
    default:
      return "Fuzzy Match";
  }
}
