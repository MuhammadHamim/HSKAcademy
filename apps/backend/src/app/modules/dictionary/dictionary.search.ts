import type {
  DictionaryMatchType,
  DictionarySearchTokens,
  IDictionaryEntry,
} from "./dictionary.interface.js";

const CHINESE_CHAR_PATTERN = /[\u3400-\u9fff]/;
const COMBINING_MARK_PATTERN = /[\u0300-\u036f]/g;
const TONE_DIGITS_PATTERN = /[1-5]/g;
const LATIN_TEXT_PATTERN = /^[a-z\s]+$/;
const PINYIN_TONE_NUMBER_PATTERN = /[1-5]/;
const PINYIN_TONE_MARK_PATTERN = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/i;
const INITIALS_ABBREVIATION_PATTERN = /^[bcdfghjklmnpqrstvwxyz]{1,6}$/;
const MAX_PINYIN_SEGMENT_LENGTH = 6;
const COMMON_ENGLISH_SHORT_WORDS = new Set([
  "a",
  "an",
  "am",
  "are",
  "as",
  "at",
  "be",
  "by",
  "do",
  "for",
  "he",
  "her",
  "hers",
  "him",
  "his",
  "i",
  "in",
  "is",
  "it",
  "its",
  "me",
  "my",
  "not",
  "of",
  "on",
  "or",
  "our",
  "ours",
  "she",
  "the",
  "their",
  "theirs",
  "them",
  "to",
  "us",
  "very",
  "was",
  "we",
  "were",
  "you",
  "your",
  "yours",
]);

const PINYIN_INITIALS = [
  "",
  "b",
  "p",
  "m",
  "f",
  "d",
  "t",
  "n",
  "l",
  "g",
  "k",
  "h",
  "j",
  "q",
  "x",
  "zh",
  "ch",
  "sh",
  "r",
  "z",
  "c",
  "s",
  "y",
  "w",
] as const;

const PINYIN_FINALS = [
  "a",
  "o",
  "e",
  "ai",
  "ei",
  "ao",
  "ou",
  "an",
  "en",
  "ang",
  "eng",
  "er",
  "i",
  "ia",
  "ie",
  "iao",
  "iu",
  "ian",
  "in",
  "iang",
  "ing",
  "iong",
  "u",
  "ua",
  "uo",
  "uai",
  "ui",
  "uan",
  "un",
  "uang",
  "ong",
  "v",
  "ve",
  "ue",
  "van",
  "vn",
] as const;

const PINYIN_STANDALONE = [
  "zhi",
  "chi",
  "shi",
  "ri",
  "zi",
  "ci",
  "si",
  "yi",
  "ya",
  "yao",
  "you",
  "ye",
  "yan",
  "yin",
  "yang",
  "ying",
  "yong",
  "wu",
  "wa",
  "wo",
  "wai",
  "wei",
  "wan",
  "wen",
  "wang",
  "weng",
  "yu",
  "yue",
  "yuan",
  "yun",
] as const;

function buildPinyinSyllableSet(): Set<string> {
  const set = new Set<string>(PINYIN_STANDALONE);

  for (const initial of PINYIN_INITIALS) {
    for (const final of PINYIN_FINALS) {
      set.add(`${initial}${final}`);
    }
  }

  return set;
}

const PINYIN_SYLLABLE_SET = buildPinyinSyllableSet();

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePinyinSyllable(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/u:/g, "v")
    .replace(/ü/g, "v")
    .normalize("NFD")
    .replace(COMBINING_MARK_PATTERN, "")
    .replace(TONE_DIGITS_PATTERN, "")
    .replace(/[^a-zv]/g, "");

  return normalized;
}

function tokenizePinyin(value: string): string[] {
  return normalizeWhitespace(value)
    .replace(/[’']/g, " ")
    .replace(/[/-]/g, " ")
    .split(/\s+/)
    .map((chunk) => normalizePinyinSyllable(chunk))
    .filter((chunk) => chunk.length > 0);
}

function normalizeEnglishText(value: string): string {
  return normalizeWhitespace(value.toLowerCase().replace(/[^a-z0-9\s]/g, " "));
}

function canSegmentAsPinyinSyllables(compactWord: string): boolean {
  if (
    !compactWord ||
    compactWord.length > 24 ||
    !/^[a-z]+$/.test(compactWord)
  ) {
    return false;
  }

  const length = compactWord.length;
  const reachable = new Array<boolean>(length + 1).fill(false);
  reachable[0] = true;

  for (let index = 0; index < length; index += 1) {
    if (!reachable[index]) {
      continue;
    }

    const endLimit = Math.min(length, index + MAX_PINYIN_SEGMENT_LENGTH);

    for (let end = index + 1; end <= endLimit; end += 1) {
      const token = compactWord.slice(index, end);
      if (PINYIN_SYLLABLE_SET.has(token)) {
        reachable[end] = true;
      }
    }
  }

  return reachable[length];
}

function uniqueTokens(tokens: Iterable<string>): string[] {
  const set = new Set<string>();

  for (const token of tokens) {
    const normalized = normalizeWhitespace(token.toLowerCase());
    if (!normalized) {
      continue;
    }
    set.add(normalized);
  }

  return Array.from(set);
}

function buildPrefixTokens(value: string, maxPrefix = 6): string[] {
  const tokenSet = new Set<string>();
  const limit = Math.min(value.length, maxPrefix);

  for (let index = 2; index <= limit; index += 1) {
    tokenSet.add(value.slice(0, index));
  }

  return Array.from(tokenSet);
}

function buildPartialPinyinTokens(syllables: string[]): string[] {
  if (syllables.length === 0) {
    return [];
  }

  const tokenSet = new Set<string>();

  for (let index = 0; index < syllables.length; index += 1) {
    const syllable = syllables[index];
    const head = syllables.slice(0, index);
    const headSpaced = head.join(" ");
    const headCompact = head.join("");
    const headInitials = head.map((item) => item[0]).join("");
    const maxPrefix = Math.min(syllable.length, 6);

    for (let prefixLength = 1; prefixLength <= maxPrefix; prefixLength += 1) {
      const prefix = syllable.slice(0, prefixLength);
      tokenSet.add(prefix);

      if (head.length > 0) {
        tokenSet.add(`${headSpaced} ${prefix}`);
        tokenSet.add(`${headCompact}${prefix}`);
        tokenSet.add(`${headInitials}${prefix}`);
      }
    }
  }

  for (let index = 1; index <= syllables.length; index += 1) {
    const slice = syllables.slice(0, index);
    tokenSet.add(slice.join(" "));
    tokenSet.add(slice.join(""));
    tokenSet.add(slice.map((item) => item[0]).join(""));
  }

  return Array.from(tokenSet);
}

function buildChineseSubtokens(word: string): string[] {
  const tokenSet = new Set<string>();
  const chars = Array.from(word.trim());
  const maxWindow = Math.min(4, chars.length);

  for (let size = 1; size <= maxWindow; size += 1) {
    for (let start = 0; start <= chars.length - size; start += 1) {
      tokenSet.add(chars.slice(start, start + size).join(""));
    }
  }

  return Array.from(tokenSet);
}

export type DictionaryTokenizedEntry = {
  pinyinToneAgnostic: string;
  englishNormalized: string[];
  searchTokens: DictionarySearchTokens;
};

export function buildSearchTokens(input: {
  simplified: string;
  traditional: string;
  pinyinNumbered: string;
  englishDefinitions: string[];
}): DictionaryTokenizedEntry {
  const pinyinSyllables = tokenizePinyin(input.pinyinNumbered);
  const pinyinToneAgnostic = pinyinSyllables.join(" ");
  const pinyinToneAgnosticCompact = pinyinSyllables.join("");
  const pinyinInitials = pinyinSyllables
    .map((syllable) => syllable[0])
    .join("");

  const normalizedEnglishDefinitions = uniqueTokens(
    input.englishDefinitions.map((definition) =>
      normalizeEnglishText(definition),
    ),
  );

  const englishTokens = new Set<string>();

  for (const definition of normalizedEnglishDefinitions) {
    englishTokens.add(definition);

    const words = definition.split(" ").filter((word) => word.length > 1);

    for (const word of words) {
      englishTokens.add(word);
    }
  }

  const exactTokens = uniqueTokens([
    input.simplified,
    input.traditional,
    ...buildChineseSubtokens(input.simplified),
    ...buildChineseSubtokens(input.traditional),
    normalizeWhitespace(input.pinyinNumbered.toLowerCase()),
    pinyinToneAgnostic,
    pinyinToneAgnosticCompact,
  ]);

  const toneAgnosticTokens = uniqueTokens([
    pinyinToneAgnostic,
    pinyinToneAgnosticCompact,
  ]);

  const initialsTokens = uniqueTokens(pinyinInitials ? [pinyinInitials] : []);
  const partialTokens = uniqueTokens(buildPartialPinyinTokens(pinyinSyllables));

  return {
    pinyinToneAgnostic,
    englishNormalized: normalizedEnglishDefinitions,
    searchTokens: {
      exact: exactTokens,
      toneAgnostic: toneAgnosticTokens,
      initials: initialsTokens,
      partial: partialTokens,
      english: uniqueTokens(englishTokens),
    },
  };
}

export type NormalizedDictionaryQuery = {
  raw: string;
  rawLower: string;
  inputType: DictionaryInputType;
  containsChinese: boolean;
  pinyinSyllables: string[];
  pinyinSpaced: string;
  pinyinCompact: string;
  initials: string;
  englishNormalized: string;
  englishWords: string[];
  hasToneDigits: boolean;
  isLikelyPinyin: boolean;
  isLikelyEnglish: boolean;
  isLikelyInitials: boolean;
};

export type DictionaryInputType = "chinese" | "pinyin" | "english" | "mixed";

export function normalizeDictionaryQuery(
  rawQuery: string,
): NormalizedDictionaryQuery {
  const raw = normalizeWhitespace(rawQuery);
  const rawLower = raw.toLowerCase();
  const pinyinSyllables = tokenizePinyin(raw);
  const englishNormalized = normalizeEnglishText(raw);
  const englishWords = englishNormalized
    .split(" ")
    .map((word) => word.trim())
    .filter((word) => word.length > 1);
  const pinyinCompact = pinyinSyllables.join("");
  const compactLatin = rawLower.replace(/\s+/g, "");
  const hasAsciiLetters = /[a-z]/.test(rawLower);
  const hasToneDigits = PINYIN_TONE_NUMBER_PATTERN.test(rawLower);
  const hasToneMarks = PINYIN_TONE_MARK_PATTERN.test(rawLower);
  const hasLatinContent = hasAsciiLetters || hasToneMarks;
  const isLatinOnly = LATIN_TEXT_PATTERN.test(rawLower);
  const containsChinese = CHINESE_CHAR_PATTERN.test(raw);
  const isLikelyInitials =
    !rawLower.includes(" ") && INITIALS_ABBREVIATION_PATTERN.test(compactLatin);
  const canSegmentAsPinyin =
    isLatinOnly && canSegmentAsPinyinSyllables(compactLatin);
  const isCommonEnglishShortWord = COMMON_ENGLISH_SHORT_WORDS.has(compactLatin);
  const isLikelyPinyin =
    !containsChinese &&
    hasLatinContent &&
    !isCommonEnglishShortWord &&
    (hasToneDigits || hasToneMarks || isLikelyInitials || canSegmentAsPinyin);
  const isLikelyEnglish =
    !containsChinese &&
    ((isLatinOnly && (isCommonEnglishShortWord || !isLikelyPinyin)) ||
      (englishWords.length > 0 && !isLikelyPinyin));

  let inputType: DictionaryInputType = "english";

  if (containsChinese && hasLatinContent) {
    inputType = "mixed";
  } else if (containsChinese) {
    inputType = "chinese";
  } else if (isLikelyPinyin) {
    inputType = "pinyin";
  } else if (isLikelyEnglish) {
    inputType = "english";
  }

  return {
    raw,
    rawLower,
    inputType,
    containsChinese,
    pinyinSyllables,
    pinyinSpaced: pinyinSyllables.join(" "),
    pinyinCompact,
    initials: pinyinSyllables.map((syllable) => syllable[0]).join(""),
    englishNormalized,
    englishWords,
    hasToneDigits,
    isLikelyPinyin,
    isLikelyEnglish,
    isLikelyInitials,
  };
}

export type DictionaryQueryLookupTokens = {
  exactTokens: string[];
  toneTokens: string[];
  initialsTokens: string[];
  partialTokens: string[];
  englishTokens: string[];
};

export function buildQueryLookupTokens(
  normalizedQuery: NormalizedDictionaryQuery,
): DictionaryQueryLookupTokens {
  const exactTokens = new Set<string>();
  const toneTokens = new Set<string>();
  const initialsTokens = new Set<string>();
  const partialTokens = new Set<string>();
  const englishTokens = new Set<string>();

  const shouldIncludePinyinTokens =
    normalizedQuery.inputType === "pinyin" ||
    normalizedQuery.inputType === "mixed" ||
    normalizedQuery.inputType === "chinese";
  const shouldIncludeEnglishTokens =
    normalizedQuery.inputType === "english" ||
    normalizedQuery.inputType === "mixed";

  if (normalizedQuery.rawLower && normalizedQuery.inputType !== "english") {
    exactTokens.add(normalizedQuery.rawLower);
  }

  if (normalizedQuery.isLikelyPinyin && shouldIncludePinyinTokens) {
    if (normalizedQuery.pinyinSpaced) {
      exactTokens.add(normalizedQuery.pinyinSpaced);
      toneTokens.add(normalizedQuery.pinyinSpaced);
      partialTokens.add(normalizedQuery.pinyinSpaced);
    }

    if (normalizedQuery.pinyinCompact) {
      exactTokens.add(normalizedQuery.pinyinCompact);
      toneTokens.add(normalizedQuery.pinyinCompact);
      partialTokens.add(normalizedQuery.pinyinCompact);
    }

    if (normalizedQuery.isLikelyInitials && normalizedQuery.initials) {
      initialsTokens.add(normalizedQuery.initials);
      partialTokens.add(normalizedQuery.initials);
    }

    for (const token of buildPartialPinyinTokens(
      normalizedQuery.pinyinSyllables,
    )) {
      partialTokens.add(token);
    }
  }

  if (normalizedQuery.englishNormalized && shouldIncludeEnglishTokens) {
    englishTokens.add(normalizedQuery.englishNormalized);
  }

  if (shouldIncludeEnglishTokens) {
    for (const word of normalizedQuery.englishWords) {
      englishTokens.add(word);
      for (const prefix of buildPrefixTokens(word)) {
        englishTokens.add(prefix);
      }
    }
  }

  return {
    exactTokens: uniqueTokens(exactTokens),
    toneTokens: uniqueTokens(toneTokens),
    initialsTokens: uniqueTokens(initialsTokens),
    partialTokens: uniqueTokens(partialTokens),
    englishTokens: uniqueTokens(englishTokens),
  };
}

type ScorableDictionaryEntry = Pick<
  IDictionaryEntry,
  | "simplified"
  | "traditional"
  | "pinyinNumbered"
  | "englishNormalized"
  | "hskLevel"
  | "searchTokens"
>;

export function scoreDictionaryEntry(
  entry: ScorableDictionaryEntry,
  normalizedQuery: NormalizedDictionaryQuery,
): {
  score: number;
  matchType: DictionaryMatchType;
} {
  const exactSet = new Set(entry.searchTokens.exact);
  const toneAgnosticSet = new Set(entry.searchTokens.toneAgnostic);
  const initialsSet = new Set(entry.searchTokens.initials);
  const englishDefinitions = entry.englishNormalized;
  const entryPinyinCompact =
    Array.from(toneAgnosticSet)
      .map((token) => token.replace(/\s+/g, ""))
      .sort((left, right) => right.length - left.length)[0] ?? "";
  const pinyinInput =
    normalizedQuery.inputType === "pinyin" ||
    normalizedQuery.inputType === "mixed";
  const englishInput =
    normalizedQuery.inputType === "english" ||
    normalizedQuery.inputType === "mixed";
  const queryEnglishPhrase = normalizedQuery.englishNormalized.trim();
  const boundaryQueryWords = normalizedQuery.englishWords.filter(
    (word) => !COMMON_ENGLISH_SHORT_WORDS.has(word),
  );
  const effectiveBoundaryWords =
    boundaryQueryWords.length > 0
      ? boundaryQueryWords
      : normalizedQuery.englishWords;
  const queryPhraseBoundaryPattern = queryEnglishPhrase
    ? new RegExp(`\\b${escapeRegex(queryEnglishPhrase)}\\b`, "i")
    : null;
  const queryPhraseStartsPattern = queryEnglishPhrase
    ? new RegExp(`^${escapeRegex(queryEnglishPhrase)}\\b`, "i")
    : null;
  const queryWordBoundaryPatterns = effectiveBoundaryWords.map(
    (word) => new RegExp(`\\b${escapeRegex(word)}\\b`, "i"),
  );
  const englishIntentBoost = englishInput ? 220 : 0;
  const englishPhraseBoost =
    Math.min(normalizedQuery.englishWords.length, 4) * 35;

  let score = 0;
  let bestPriority = 0;
  let matchType: DictionaryMatchType = "fuzzy";

  const setMatchType = (
    candidate: DictionaryMatchType,
    priority: number,
    boost: number,
  ) => {
    score += boost;
    if (priority > bestPriority) {
      bestPriority = priority;
      matchType = candidate;
    }
  };

  if (normalizedQuery.containsChinese) {
    if (
      entry.simplified === normalizedQuery.raw ||
      entry.traditional === normalizedQuery.raw
    ) {
      setMatchType("exact-hanzi", 8, 1600);
    } else if (
      entry.simplified.includes(normalizedQuery.raw) ||
      entry.traditional.includes(normalizedQuery.raw)
    ) {
      setMatchType("fuzzy", 1, 520);
    }
  }

  if (normalizedQuery.isLikelyPinyin && pinyinInput) {
    const pinyinExactCandidates = [
      normalizedQuery.rawLower,
      normalizedQuery.pinyinSpaced,
      normalizedQuery.pinyinCompact,
    ].filter((token) => token.length > 0);

    if (pinyinExactCandidates.some((token) => exactSet.has(token))) {
      setMatchType("exact-pinyin", 7, 1280);
    }

    if (pinyinExactCandidates.some((token) => toneAgnosticSet.has(token))) {
      setMatchType("tone-agnostic", 6, 980);
    }

    if (
      normalizedQuery.isLikelyInitials &&
      normalizedQuery.initials &&
      initialsSet.has(normalizedQuery.initials)
    ) {
      setMatchType("pinyin-initials", 5, 820);
    }

    const hasPartialExact = pinyinExactCandidates
      .map((token) => token.replace(/\s+/g, ""))
      .some(
        (token) => token.length > 0 && entryPinyinCompact.startsWith(token),
      );

    if (hasPartialExact) {
      setMatchType("partial-pinyin", 4, 640);
    } else if (
      normalizedQuery.pinyinCompact &&
      entryPinyinCompact.includes(normalizedQuery.pinyinCompact)
    ) {
      setMatchType("partial-pinyin", 4, 480);
    }
  }

  if (englishInput) {
    let bestEnglishScore = 0;
    let bestEnglishMatchType: DictionaryMatchType = "fuzzy";

    for (const definition of englishDefinitions) {
      if (!definition) {
        continue;
      }

      const wordCount = Math.max(
        1,
        definition.split(" ").filter((word) => word.length > 0).length,
      );
      const conciseBoost = Math.max(0, 120 - wordCount * 12);
      const definitionLengthBoost = Math.max(0, 80 - definition.length);

      if (queryEnglishPhrase && definition === queryEnglishPhrase) {
        const candidateScore =
          1450 +
          conciseBoost +
          definitionLengthBoost +
          englishIntentBoost +
          englishPhraseBoost;

        if (candidateScore > bestEnglishScore) {
          bestEnglishScore = candidateScore;
          bestEnglishMatchType = "english-exact";
        }
        continue;
      }

      if (queryPhraseStartsPattern?.test(definition)) {
        const candidateScore =
          1080 +
          conciseBoost +
          definitionLengthBoost +
          Math.floor(englishIntentBoost * 0.85) +
          englishPhraseBoost;

        if (candidateScore > bestEnglishScore) {
          bestEnglishScore = candidateScore;
          bestEnglishMatchType = "english-prefix";
        }
        continue;
      }

      if (queryPhraseBoundaryPattern?.test(definition)) {
        const candidateScore =
          900 +
          conciseBoost +
          Math.floor(definitionLengthBoost * 0.9) +
          Math.floor(englishIntentBoost * 0.8) +
          englishPhraseBoost;

        if (candidateScore > bestEnglishScore) {
          bestEnglishScore = candidateScore;
          bestEnglishMatchType = "english-prefix";
        }
        continue;
      }

      let boundaryHitCount = 0;
      for (const pattern of queryWordBoundaryPatterns) {
        if (pattern.test(definition)) {
          boundaryHitCount += 1;
        }
      }

      if (boundaryHitCount > 0) {
        const candidateScore =
          720 +
          boundaryHitCount * 70 +
          conciseBoost +
          Math.floor(definitionLengthBoost * 0.8) +
          Math.floor(englishIntentBoost * 0.65);

        if (candidateScore > bestEnglishScore) {
          bestEnglishScore = candidateScore;
          bestEnglishMatchType = "english-prefix";
        }
        continue;
      }

      if (queryEnglishPhrase && definition.includes(queryEnglishPhrase)) {
        const candidateScore = 260 + Math.floor(englishIntentBoost * 0.35);

        if (candidateScore > bestEnglishScore) {
          bestEnglishScore = candidateScore;
          bestEnglishMatchType = "fuzzy";
        }
      }
    }

    if (bestEnglishScore > 0) {
      const priority =
        bestEnglishMatchType === "english-exact"
          ? 3
          : bestEnglishMatchType === "english-prefix"
            ? 2
            : 1;
      setMatchType(bestEnglishMatchType, priority, bestEnglishScore);
    }
  }

  score += Math.max(0, 40 - entry.simplified.length * 3);

  if (entry.hskLevel != null) {
    score += englishInput
      ? Math.max(0, 85 - entry.hskLevel * 8)
      : Math.max(0, 30 - entry.hskLevel * 2);
  }

  if (score === 0) {
    score = 1;
  }

  return { score, matchType };
}
