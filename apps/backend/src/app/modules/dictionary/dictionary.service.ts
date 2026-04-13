import { constants as fsConstants } from "node:fs";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import ccCedict from "cc-cedict";
import { singleton } from "tsyringe";
import { VocabularyModel } from "@/app/modules/vocabulary/vocabulary.model.js";
import AppError from "@/lib/errors/AppError.js";
import logger from "@/lib/logger.js";
import type {
  DictionaryMatchType,
  IDictionaryPreloadEntry,
  IDictionaryPreloadParams,
  IDictionaryPreloadResponse,
  IDictionaryReindexResult,
  IDictionarySearchItem,
  IDictionarySearchParams,
  IDictionarySearchResponse,
} from "./dictionary.interface.js";

type RawDictionaryEntry = Record<string, unknown>;
type CedictRow = [string, string, string, string | string[], ...Array<unknown>];

type IndexedDictionaryEntry = {
  id: string;
  simplified: string;
  traditional: string;
  pinyinNumbered: string;
  pinyinToneAgnostic: string;
  pinyinToneAgnosticCompact: string;
  pinyinNumberedCompact: string;
  pinyinInitials: string;
  englishDefinitions: string[];
  englishNormalized: string[];
  englishWords: string[];
  hskLevel: number | null;
};

type DictionaryIndexes = {
  chineseExact: Map<string, number[]>;
  chinesePrefix: Map<string, number[]>;
  pinyinExact: Map<string, number[]>;
  pinyinPrefix: Map<string, number[]>;
  pinyinInitials: Map<string, number[]>;
  englishExact: Map<string, number[]>;
  englishWord: Map<string, number[]>;
  englishPrefix: Map<string, number[]>;
};

type DictionarySearchContext = {
  queryRaw: string;
  queryChinese: string;
  containsChinese: boolean;
  queryPinyinBase: string;
  queryPinyinBaseCompact: string;
  queryPinyinNumbered: string;
  queryPinyinNumberedCompact: string;
  queryInitials: string;
  queryEnglish: string;
  queryEnglishWords: string[];
};

type DictionarySourceLoadResult = {
  rows: unknown[];
  sourceLabel: string;
};

type CachedEntry<T> = {
  value: T;
  expiresAt: number;
};

type VocabularyLevelRow = {
  titleZh: string;
  level: number;
};

const CHINESE_CHAR_PATTERN = /[\u3400-\u9fff]/;
const NON_CHINESE_SPACE_PATTERN = /\s+/g;
const NON_ALPHANUMERIC_PATTERN = /[^a-z0-9\s]/g;
const NON_PINYIN_PATTERN = /[^a-z0-9\s]/g;

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 500;
const SEARCH_DEFAULT_LIMIT = 25;
const SEARCH_MAX_LIMIT = 100;
const PRELOAD_MAX_LIMIT = 2000;
const ENGLISH_PREFIX_MAX_LENGTH = 10;
const CHINESE_PREFIX_MAX_LENGTH = 8;
const PINYIN_PREFIX_MAX_LENGTH = 12;
const MAX_CANDIDATES_TO_SCORE = 8000;
const REINDEX_YIELD_EVERY_ROWS = 1500;

const COMMON_ENGLISH_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "to",
  "was",
  "were",
  "with",
]);

const TONE_MARK_TO_NUMBERED: Record<string, string> = {
  "\u0101": "a1",
  "\u00e1": "a2",
  "\u01ce": "a3",
  "\u00e0": "a4",
  "\u0113": "e1",
  "\u00e9": "e2",
  "\u011b": "e3",
  "\u00e8": "e4",
  "\u012b": "i1",
  "\u00ed": "i2",
  "\u01d0": "i3",
  "\u00ec": "i4",
  "\u014d": "o1",
  "\u00f3": "o2",
  "\u01d2": "o3",
  "\u00f2": "o4",
  "\u016b": "u1",
  "\u00fa": "u2",
  "\u01d4": "u3",
  "\u00f9": "u4",
  "\u01d6": "v1",
  "\u01d8": "v2",
  "\u01da": "v3",
  "\u01dc": "v4",
  "\u00fc": "v",
};

const TONE_MARK_TO_BASE: Record<string, string> = {
  "\u0101": "a",
  "\u00e1": "a",
  "\u01ce": "a",
  "\u00e0": "a",
  "\u0113": "e",
  "\u00e9": "e",
  "\u011b": "e",
  "\u00e8": "e",
  "\u012b": "i",
  "\u00ed": "i",
  "\u01d0": "i",
  "\u00ec": "i",
  "\u014d": "o",
  "\u00f3": "o",
  "\u01d2": "o",
  "\u00f2": "o",
  "\u016b": "u",
  "\u00fa": "u",
  "\u01d4": "u",
  "\u00f9": "u",
  "\u01d6": "v",
  "\u01d8": "v",
  "\u01da": "v",
  "\u01dc": "v",
  "\u00fc": "v",
};

class ExpiringLruCache<T> {
  private readonly cache = new Map<string, CachedEntry<T>>();

  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number,
  ) {}

  get(key: string): T | null {
    const cached = this.cache.get(key);
    if (!cached) {
      return null;
    }

    if (Date.now() > cached.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    this.cache.delete(key);
    this.cache.set(key, cached);

    return cached.value;
  }

  set(key: string, value: T): void {
    const payload: CachedEntry<T> = {
      value,
      expiresAt: Date.now() + this.ttlMs,
    };

    if (this.cache.has(key)) {
      this.cache.delete(key);
    }

    this.cache.set(key, payload);

    while (this.cache.size > this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (typeof oldestKey !== "string") {
        break;
      }
      this.cache.delete(oldestKey);
    }
  }

  clear(): void {
    this.cache.clear();
  }
}

function normalizeWhitespace(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

function compactAlphaNumeric(input: string): string {
  return input.replace(/[^a-z0-9]/g, "");
}

function normalizeChinese(input: string): string {
  return input.trim().replace(NON_CHINESE_SPACE_PATTERN, "");
}

function normalizeEnglishText(input: string): string {
  return normalizeWhitespace(
    input.toLowerCase().replace(NON_ALPHANUMERIC_PATTERN, " "),
  );
}

function normalizePinyinNumbered(input: string): string {
  const lowered = input.toLowerCase();
  let normalized = "";

  for (const char of lowered) {
    const toneNumbered = TONE_MARK_TO_NUMBERED[char];
    if (toneNumbered) {
      normalized += toneNumbered;
      continue;
    }

    if (char === "\u00fc") {
      normalized += "v";
      continue;
    }

    if ((char >= "a" && char <= "z") || (char >= "0" && char <= "9")) {
      normalized += char;
      continue;
    }

    normalized += " ";
  }

  return normalizeWhitespace(normalized.replace(NON_PINYIN_PATTERN, " "));
}

function normalizePinyinBase(input: string): string {
  const lowered = input.toLowerCase();
  let normalized = "";

  for (const char of lowered) {
    const toneBase = TONE_MARK_TO_BASE[char];
    if (toneBase) {
      normalized += toneBase;
      continue;
    }

    if (char === "\u00fc") {
      normalized += "v";
      continue;
    }

    if (char >= "1" && char <= "5") {
      continue;
    }

    if (char >= "a" && char <= "z") {
      normalized += char;
      continue;
    }

    normalized += " ";
  }

  return normalizeWhitespace(normalized.replace(NON_PINYIN_PATTERN, " "));
}

function extractPinyinInitials(pinyinBase: string): string {
  const syllables = pinyinBase.split(" ").filter(Boolean);
  return syllables.map((syllable) => syllable[0] ?? "").join("");
}

function toOptionalNumber(input: unknown): number | null {
  if (typeof input === "number" && Number.isFinite(input)) {
    const rounded = Math.trunc(input);
    return rounded > 0 ? rounded : null;
  }

  if (typeof input === "string") {
    const parsed = Number.parseInt(input.trim(), 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return null;
}

function uniqueStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const normalized = value.trim();
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}

function splitEnglishDefinitionsFromString(value: string): string[] {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) {
    return [];
  }

  const parts = trimmed
    .split(/[\/;\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (parts.length > 0) {
    return parts;
  }

  return [trimmed];
}

function normalizeEnglishDefinitions(value: unknown): string[] {
  if (Array.isArray(value)) {
    const results: string[] = [];
    for (const item of value) {
      if (typeof item !== "string") {
        continue;
      }
      for (const definition of splitEnglishDefinitionsFromString(item)) {
        results.push(definition);
      }
    }
    return uniqueStrings(results);
  }

  if (typeof value === "string") {
    return uniqueStrings(splitEnglishDefinitionsFromString(value));
  }

  return [];
}

function readStringField(
  entry: RawDictionaryEntry,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = entry[key];
    if (typeof value !== "string") {
      continue;
    }

    const normalized = value.trim();
    if (normalized.length > 0) {
      return normalized;
    }
  }

  return undefined;
}

function readEnglishField(entry: RawDictionaryEntry): string[] {
  const candidates: unknown[] = [
    entry.english,
    entry.englishDefinitions,
    entry.definitions,
    entry.definition,
    entry.gloss,
    entry.translation,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeEnglishDefinitions(candidate);
    if (normalized.length > 0) {
      return normalized;
    }
  }

  return [];
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

@singleton()
export class DictionaryService {
  private entries: IndexedDictionaryEntry[] = [];
  private indexes: DictionaryIndexes = this.createEmptyIndexes();
  private indexingPromise: Promise<IDictionaryReindexResult> | null = null;
  private isIndexed = false;
  private cedictRowCount = 0;
  private totalIndexedEntries = 0;
  private hskMappedRows = 0;
  private readonly searchCache =
    new ExpiringLruCache<IDictionarySearchResponse>(
      SEARCH_CACHE_MAX_ENTRIES,
      SEARCH_CACHE_TTL_MS,
    );

  async search(
    params: IDictionarySearchParams,
  ): Promise<IDictionarySearchResponse> {
    const startedAt = Date.now();
    const query = normalizeWhitespace(params.query);

    if (!query) {
      throw new AppError(400, "Search query is required");
    }

    await this.ensureDictionaryIndexed();

    const limit = Math.min(
      Math.max(Math.trunc(params.limit || SEARCH_DEFAULT_LIMIT), 1),
      SEARCH_MAX_LIMIT,
    );

    const cacheKey = this.buildSearchCacheKey({
      query,
      limit,
      hskLevel: params.hskLevel,
    });

    const cached = this.searchCache.get(cacheKey);
    if (cached) {
      return {
        ...cached,
        source: "memory-cache",
        durationMs: Date.now() - startedAt,
      };
    }

    const context = this.buildSearchContext(query);
    const candidateIndexes = this.collectCandidateIndexes(context);
    const scored = this.scoreCandidates({
      candidateIndexes,
      context,
      hskLevel: params.hskLevel,
    });

    const items: IDictionarySearchItem[] = scored
      .slice(0, limit)
      .map(({ entry, score, matchType }) => ({
        id: entry.id,
        traditional: entry.traditional,
        simplified: entry.simplified,
        pinyinNumbered: entry.pinyinNumbered,
        pinyinToneAgnostic: entry.pinyinToneAgnostic,
        englishDefinitions: entry.englishDefinitions,
        hskLevel: entry.hskLevel,
        score,
        matchType,
      }));

    const response: IDictionarySearchResponse = {
      query,
      limit,
      hskLevel: params.hskLevel,
      source: "memory-cache",
      durationMs: Date.now() - startedAt,
      totalCandidates: scored.length,
      totalIndexedEntries: this.totalIndexedEntries,
      items,
    };

    this.searchCache.set(cacheKey, response);

    return response;
  }

  async preload(
    params: IDictionaryPreloadParams,
  ): Promise<IDictionaryPreloadResponse> {
    await this.ensureDictionaryIndexed();

    const cursor = Math.max(0, Math.trunc(params.cursor));
    const limit = Math.min(
      Math.max(Math.trunc(params.limit || SEARCH_DEFAULT_LIMIT), 1),
      PRELOAD_MAX_LIMIT,
    );
    const hskOnly = params.hskOnly === true;

    const items: IDictionaryPreloadEntry[] = [];
    let pointer = cursor;

    while (pointer < this.entries.length && items.length < limit) {
      const entry = this.entries[pointer];
      pointer += 1;

      if (!entry) {
        continue;
      }

      if (hskOnly && entry.hskLevel == null) {
        continue;
      }

      items.push({
        id: entry.id,
        traditional: entry.traditional,
        simplified: entry.simplified,
        pinyinNumbered: entry.pinyinNumbered,
        pinyinToneAgnostic: entry.pinyinToneAgnostic,
        englishDefinitions: entry.englishDefinitions,
        hskLevel: entry.hskLevel,
      });
    }

    return {
      cursor,
      nextCursor: pointer >= this.entries.length ? null : pointer,
      limit,
      hskOnly,
      totalIndexedEntries: this.totalIndexedEntries,
      items,
    };
  }

  async warmup(): Promise<{
    backend: "memory";
    totalIndexedEntries: number;
  }> {
    await this.ensureDictionaryIndexed();

    return {
      backend: "memory",
      totalIndexedEntries: this.totalIndexedEntries,
    };
  }

  async reindex(force = true): Promise<IDictionaryReindexResult> {
    if (!force && this.isIndexed && this.totalIndexedEntries > 0) {
      return {
        totalRows: this.cedictRowCount,
        processedRows: this.totalIndexedEntries,
        insertedRows: this.totalIndexedEntries,
        skippedDuplicateRows: Math.max(
          0,
          this.cedictRowCount - this.totalIndexedEntries,
        ),
        hskMappedRows: this.hskMappedRows,
        totalIndexedEntries: this.totalIndexedEntries,
        durationMs: 0,
      };
    }

    if (this.indexingPromise) {
      return this.indexingPromise;
    }

    this.indexingPromise = this.performReindex().finally(() => {
      this.indexingPromise = null;
    });

    return this.indexingPromise;
  }

  private async ensureDictionaryIndexed(): Promise<void> {
    if (this.isIndexed && this.totalIndexedEntries > 0) {
      return;
    }

    await this.reindex(false);
  }

  private async performReindex(): Promise<IDictionaryReindexResult> {
    const startedAt = Date.now();
    const { rows, sourceLabel } = await this.loadDictionaryRows();
    const hskByWord = await this.loadHskVocabularyMapFromDatabase();

    const nextEntries: IndexedDictionaryEntry[] = [];
    const dedupe = new Set<string>();

    let processedRows = 0;
    let insertedRows = 0;
    let skippedDuplicateRows = 0;
    let hskMappedRows = 0;

    for (let index = 0; index < rows.length; index += 1) {
      processedRows += 1;
      const normalized = this.normalizeRawEntry(rows[index], index, hskByWord);

      if (!normalized) {
        continue;
      }

      const dedupeKey = `${normalized.simplified}::${normalized.traditional}::${normalized.pinyinNumbered}::${normalized.englishDefinitions[0] ?? ""}`;
      if (dedupe.has(dedupeKey)) {
        skippedDuplicateRows += 1;
        continue;
      }
      dedupe.add(dedupeKey);

      if (normalized.hskLevel != null) {
        hskMappedRows += 1;
      }

      nextEntries.push(normalized);
      insertedRows += 1;

      if (index > 0 && index % REINDEX_YIELD_EVERY_ROWS === 0) {
        await yieldToEventLoop();
      }
    }

    const nextIndexes = this.createEmptyIndexes();

    for (let index = 0; index < nextEntries.length; index += 1) {
      const entry = nextEntries[index];
      if (!entry) {
        continue;
      }
      this.indexEntry(nextIndexes, entry, index);

      if (index > 0 && index % REINDEX_YIELD_EVERY_ROWS === 0) {
        await yieldToEventLoop();
      }
    }

    this.entries = nextEntries;
    this.indexes = nextIndexes;
    this.cedictRowCount = rows.length;
    this.totalIndexedEntries = nextEntries.length;
    this.hskMappedRows = hskMappedRows;
    this.isIndexed = true;
    this.searchCache.clear();

    const result: IDictionaryReindexResult = {
      totalRows: rows.length,
      processedRows,
      insertedRows,
      skippedDuplicateRows,
      hskMappedRows,
      totalIndexedEntries: nextEntries.length,
      durationMs: Date.now() - startedAt,
    };

    logger.info(
      {
        source: sourceLabel,
        totalRows: result.totalRows,
        processedRows: result.processedRows,
        insertedRows: result.insertedRows,
        skippedDuplicateRows: result.skippedDuplicateRows,
        hskMappedRows: result.hskMappedRows,
        totalIndexedEntries: result.totalIndexedEntries,
        durationMs: result.durationMs,
      },
      "Dictionary index ready in memory",
    );

    return result;
  }

  private async loadDictionaryRows(): Promise<DictionarySourceLoadResult> {
    const configured = process.env.DICTIONARY_JSON_PATH?.trim();
    const rawCandidatePaths = configured
      ? [path.resolve(process.cwd(), configured)]
      : [
          path.resolve(process.cwd(), "data/dictionary.json"),
          path.resolve(process.cwd(), "apps/backend/data/dictionary.json"),
          path.resolve(process.cwd(), "../backend/data/dictionary.json"),
          path.resolve(
            process.cwd(),
            "../../apps/backend/data/dictionary.json",
          ),
        ];

    const candidatePaths = Array.from(new Set(rawCandidatePaths));
    const readablePaths: string[] = [];

    for (const candidatePath of candidatePaths) {
      if (await this.canReadFile(candidatePath)) {
        readablePaths.push(candidatePath);
      }
    }

    if (readablePaths.length === 0) {
      if (configured) {
        logger.warn(
          {
            path: candidatePaths[0],
          },
          "Configured dictionary JSON file not found or unreadable; using bundled cc-cedict data",
        );
      } else {
        logger.info(
          "No custom dictionary JSON file found; using bundled cc-cedict data",
        );
      }

      return {
        rows: (ccCedict.data.all as CedictRow[]) ?? [],
        sourceLabel: "cc-cedict",
      };
    }

    for (const candidatePath of readablePaths) {
      try {
        const raw = await readFile(candidatePath, "utf8");
        const parsed = JSON.parse(raw) as unknown;
        const rows = this.extractRowsFromParsedJson(parsed);

        if (rows.length === 0) {
          throw new Error("Dictionary JSON is empty");
        }

        return {
          rows,
          sourceLabel: candidatePath,
        };
      } catch (error) {
        logger.warn(
          {
            path: candidatePath,
            error,
          },
          "Dictionary JSON load attempt failed",
        );
      }
    }

    logger.warn(
      {
        paths: readablePaths,
      },
      "Dictionary JSON file(s) could not be parsed; falling back to bundled cc-cedict data",
    );

    return {
      rows: (ccCedict.data.all as CedictRow[]) ?? [],
      sourceLabel: "cc-cedict",
    };
  }

  private async canReadFile(filePath: string): Promise<boolean> {
    try {
      await access(filePath, fsConstants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  private extractRowsFromParsedJson(parsed: unknown): unknown[] {
    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (parsed && typeof parsed === "object") {
      const payload = parsed as Record<string, unknown>;
      const candidateKeys = ["entries", "data", "items", "dictionary"];

      for (const key of candidateKeys) {
        const candidate = payload[key];
        if (Array.isArray(candidate)) {
          return candidate;
        }
      }
    }

    return [];
  }

  private normalizeRawEntry(
    raw: unknown,
    rowIndex: number,
    hskByWord: Map<string, number>,
  ): IndexedDictionaryEntry | null {
    if (Array.isArray(raw)) {
      return this.normalizeCedictArrayRow(raw, rowIndex, hskByWord);
    }

    if (!raw || typeof raw !== "object") {
      return null;
    }

    const entry = raw as RawDictionaryEntry;

    const simplified = readStringField(entry, [
      "simplified",
      "chinese",
      "hanzi",
      "word",
      "simplifiedChinese",
    ]);
    const traditional =
      readStringField(entry, ["traditional", "traditionalChinese"]) ??
      simplified;

    if (!simplified && !traditional) {
      return null;
    }

    const pinyinTone =
      readStringField(entry, [
        "pinyin_tone",
        "pinyinTone",
        "pinyin",
        "pinyinMarked",
      ]) ?? "";
    const pinyinNumberedRaw =
      readStringField(entry, [
        "pinyin_numbered",
        "pinyinNumbered",
        "pinyinNumeric",
      ]) ?? pinyinTone;

    const englishDefinitions = readEnglishField(entry);
    if (englishDefinitions.length === 0) {
      return null;
    }

    const pinyinNumbered = normalizePinyinNumbered(pinyinNumberedRaw);
    const pinyinToneAgnostic = normalizePinyinBase(pinyinNumberedRaw);

    const hskLevel =
      toOptionalNumber(entry.hskLevel ?? entry.hsk ?? entry.level) ??
      this.resolveMappedHskLevel({
        simplified: simplified ?? traditional ?? "",
        traditional: traditional ?? simplified ?? "",
        hskByWord,
      });

    const id = readStringField(entry, ["id", "_id"]) ?? String(rowIndex + 1);

    const englishNormalized = uniqueStrings(
      englishDefinitions
        .map((definition) => normalizeEnglishText(definition))
        .filter((definition) => definition.length > 0),
    );

    const englishWords = uniqueStrings(
      englishNormalized.flatMap((definition) =>
        definition
          .split(" ")
          .filter(
            (word) => word.length >= 2 && !COMMON_ENGLISH_STOP_WORDS.has(word),
          ),
      ),
    );

    return {
      id,
      simplified: simplified ?? traditional ?? "",
      traditional: traditional ?? simplified ?? "",
      pinyinNumbered,
      pinyinToneAgnostic,
      pinyinToneAgnosticCompact: compactAlphaNumeric(pinyinToneAgnostic),
      pinyinNumberedCompact: compactAlphaNumeric(pinyinNumbered),
      pinyinInitials: extractPinyinInitials(pinyinToneAgnostic),
      englishDefinitions,
      englishNormalized,
      englishWords,
      hskLevel,
    };
  }

  private normalizeCedictArrayRow(
    row: unknown[],
    rowIndex: number,
    hskByWord: Map<string, number>,
  ): IndexedDictionaryEntry | null {
    const traditional = String(row[0] ?? "").trim();
    const simplified = String(row[1] ?? "").trim();
    const pinyinRaw = String(row[2] ?? "").trim();
    const englishDefinitions = normalizeEnglishDefinitions(row[3]);

    if (!simplified || englishDefinitions.length === 0) {
      return null;
    }

    const pinyinNumbered = normalizePinyinNumbered(pinyinRaw);
    const pinyinToneAgnostic = normalizePinyinBase(pinyinRaw);

    const englishNormalized = uniqueStrings(
      englishDefinitions
        .map((definition) => normalizeEnglishText(definition))
        .filter((definition) => definition.length > 0),
    );

    const englishWords = uniqueStrings(
      englishNormalized.flatMap((definition) =>
        definition
          .split(" ")
          .filter(
            (word) => word.length >= 2 && !COMMON_ENGLISH_STOP_WORDS.has(word),
          ),
      ),
    );

    const hskLevel =
      toOptionalNumber(row[4]) ??
      this.resolveMappedHskLevel({
        simplified,
        traditional,
        hskByWord,
      });

    return {
      id: String(rowIndex + 1),
      simplified,
      traditional: traditional || simplified,
      pinyinNumbered,
      pinyinToneAgnostic,
      pinyinToneAgnosticCompact: compactAlphaNumeric(pinyinToneAgnostic),
      pinyinNumberedCompact: compactAlphaNumeric(pinyinNumbered),
      pinyinInitials: extractPinyinInitials(pinyinToneAgnostic),
      englishDefinitions,
      englishNormalized,
      englishWords,
      hskLevel,
    };
  }

  private resolveMappedHskLevel(input: {
    simplified: string;
    traditional: string;
    hskByWord: Map<string, number>;
  }): number | null {
    const simplifiedKey = normalizeChinese(input.simplified);
    const traditionalKey = normalizeChinese(input.traditional);
    const levels: number[] = [];

    const simplifiedLevel = input.hskByWord.get(simplifiedKey);
    if (typeof simplifiedLevel === "number") {
      levels.push(simplifiedLevel);
    }

    const traditionalLevel = input.hskByWord.get(traditionalKey);
    if (typeof traditionalLevel === "number") {
      levels.push(traditionalLevel);
    }

    if (levels.length === 0) {
      return null;
    }

    return Math.min(...levels);
  }

  private async loadHskVocabularyMapFromDatabase(): Promise<
    Map<string, number>
  > {
    const hskByWord = new Map<string, number>();

    try {
      const rows = await VocabularyModel.aggregate<VocabularyLevelRow>([
        {
          $lookup: {
            from: "courses",
            localField: "course",
            foreignField: "_id",
            as: "courseDoc",
          },
        },
        {
          $unwind: "$courseDoc",
        },
        {
          $match: {
            "courseDoc.level": { $gte: 1, $lte: 9 },
          },
        },
        {
          $project: {
            _id: 0,
            titleZh: 1,
            level: "$courseDoc.level",
          },
        },
      ]).exec();

      for (const row of rows) {
        const titleZh = normalizeChinese(
          typeof row.titleZh === "string" ? row.titleZh : "",
        );
        const level = toOptionalNumber(row.level);

        if (!titleZh || level == null) {
          continue;
        }

        const existing = hskByWord.get(titleZh);
        if (existing == null || level < existing) {
          hskByWord.set(titleZh, level);
        }
      }

      logger.info(
        {
          mappedWords: hskByWord.size,
          vocabularyRows: rows.length,
        },
        "Loaded HSK dictionary mapping from vocabulary database",
      );
    } catch (error) {
      logger.warn(
        { error },
        "Failed to load HSK mapping from vocabulary database; using source-only mapping",
      );
    }

    return hskByWord;
  }

  private createEmptyIndexes(): DictionaryIndexes {
    return {
      chineseExact: new Map<string, number[]>(),
      chinesePrefix: new Map<string, number[]>(),
      pinyinExact: new Map<string, number[]>(),
      pinyinPrefix: new Map<string, number[]>(),
      pinyinInitials: new Map<string, number[]>(),
      englishExact: new Map<string, number[]>(),
      englishWord: new Map<string, number[]>(),
      englishPrefix: new Map<string, number[]>(),
    };
  }

  private indexEntry(
    indexes: DictionaryIndexes,
    entry: IndexedDictionaryEntry,
    entryIndex: number,
  ): void {
    const simplified = normalizeChinese(entry.simplified);
    const traditional = normalizeChinese(entry.traditional);

    this.addIndexValue(indexes.chineseExact, simplified, entryIndex);
    this.addIndexValue(indexes.chineseExact, traditional, entryIndex);
    this.addChinesePrefixes(indexes.chinesePrefix, simplified, entryIndex);
    this.addChinesePrefixes(indexes.chinesePrefix, traditional, entryIndex);

    this.addIndexValue(
      indexes.pinyinExact,
      entry.pinyinToneAgnostic,
      entryIndex,
    );
    this.addIndexValue(
      indexes.pinyinExact,
      entry.pinyinToneAgnosticCompact,
      entryIndex,
    );
    this.addIndexValue(
      indexes.pinyinExact,
      entry.pinyinNumberedCompact,
      entryIndex,
    );

    this.addAsciiPrefixes(
      indexes.pinyinPrefix,
      entry.pinyinToneAgnosticCompact,
      entryIndex,
      PINYIN_PREFIX_MAX_LENGTH,
    );
    this.addAsciiPrefixes(
      indexes.pinyinPrefix,
      entry.pinyinNumberedCompact,
      entryIndex,
      PINYIN_PREFIX_MAX_LENGTH,
    );

    this.addIndexValue(
      indexes.pinyinInitials,
      entry.pinyinInitials,
      entryIndex,
    );

    for (const definition of entry.englishNormalized) {
      this.addIndexValue(indexes.englishExact, definition, entryIndex);
    }

    for (const word of entry.englishWords) {
      this.addIndexValue(indexes.englishWord, word, entryIndex);
      this.addAsciiPrefixes(
        indexes.englishPrefix,
        word,
        entryIndex,
        ENGLISH_PREFIX_MAX_LENGTH,
      );
    }
  }

  private addIndexValue(
    index: Map<string, number[]>,
    token: string,
    entryIndex: number,
  ): void {
    const normalized = token.trim();
    if (!normalized) {
      return;
    }

    const existing = index.get(normalized);
    if (!existing) {
      index.set(normalized, [entryIndex]);
      return;
    }

    const last = existing[existing.length - 1];
    if (last !== entryIndex) {
      existing.push(entryIndex);
    }
  }

  private addChinesePrefixes(
    index: Map<string, number[]>,
    word: string,
    entryIndex: number,
  ): void {
    const chars = Array.from(word);
    const maxLength = Math.min(CHINESE_PREFIX_MAX_LENGTH, chars.length);

    for (let size = 1; size <= maxLength; size += 1) {
      this.addIndexValue(index, chars.slice(0, size).join(""), entryIndex);
    }
  }

  private addAsciiPrefixes(
    index: Map<string, number[]>,
    token: string,
    entryIndex: number,
    maxLength: number,
  ): void {
    const normalized = compactAlphaNumeric(token);
    const cappedMax = Math.min(maxLength, normalized.length);

    for (let size = 2; size <= cappedMax; size += 1) {
      this.addIndexValue(index, normalized.slice(0, size), entryIndex);
    }
  }

  private buildSearchContext(query: string): DictionarySearchContext {
    const queryRaw = normalizeWhitespace(query);
    const queryChinese = normalizeChinese(queryRaw);
    const queryPinyinBase = normalizePinyinBase(queryRaw);
    const queryPinyinNumbered = normalizePinyinNumbered(queryRaw);
    const queryEnglish = normalizeEnglishText(queryRaw);

    return {
      queryRaw,
      queryChinese,
      containsChinese: CHINESE_CHAR_PATTERN.test(queryRaw),
      queryPinyinBase,
      queryPinyinBaseCompact: compactAlphaNumeric(queryPinyinBase),
      queryPinyinNumbered,
      queryPinyinNumberedCompact: compactAlphaNumeric(queryPinyinNumbered),
      queryInitials: extractPinyinInitials(queryPinyinBase),
      queryEnglish,
      queryEnglishWords: uniqueStrings(
        queryEnglish
          .split(" ")
          .filter(
            (word) => word.length >= 2 && !COMMON_ENGLISH_STOP_WORDS.has(word),
          ),
      ),
    };
  }

  private collectCandidateIndexes(context: DictionarySearchContext): number[] {
    const candidateIndexes = new Set<number>();

    const addFromIndex = (index: Map<string, number[]>, token: string) => {
      const ids = index.get(token);
      if (!ids) {
        return;
      }
      for (const id of ids) {
        candidateIndexes.add(id);
      }
    };

    if (context.containsChinese && context.queryChinese) {
      addFromIndex(this.indexes.chineseExact, context.queryChinese);

      if (context.queryChinese.length <= CHINESE_PREFIX_MAX_LENGTH) {
        addFromIndex(this.indexes.chinesePrefix, context.queryChinese);
      } else {
        addFromIndex(
          this.indexes.chinesePrefix,
          context.queryChinese.slice(0, CHINESE_PREFIX_MAX_LENGTH),
        );
      }
    }

    if (context.queryPinyinBaseCompact.length >= 2) {
      addFromIndex(this.indexes.pinyinExact, context.queryPinyinBase);
      addFromIndex(this.indexes.pinyinExact, context.queryPinyinBaseCompact);
      addFromIndex(this.indexes.pinyinPrefix, context.queryPinyinBaseCompact);
    }

    if (context.queryPinyinNumberedCompact.length >= 2) {
      addFromIndex(
        this.indexes.pinyinExact,
        context.queryPinyinNumberedCompact,
      );
      addFromIndex(
        this.indexes.pinyinPrefix,
        context.queryPinyinNumberedCompact,
      );
    }

    if (context.queryInitials.length >= 2) {
      addFromIndex(this.indexes.pinyinInitials, context.queryInitials);
    }

    if (context.queryEnglish.length >= 2) {
      addFromIndex(this.indexes.englishExact, context.queryEnglish);
      addFromIndex(this.indexes.englishPrefix, context.queryEnglish);
    }

    for (const word of context.queryEnglishWords) {
      addFromIndex(this.indexes.englishWord, word);
      addFromIndex(this.indexes.englishPrefix, word);
    }

    const candidates = Array.from(candidateIndexes);
    if (candidates.length <= MAX_CANDIDATES_TO_SCORE) {
      return candidates;
    }

    return candidates.slice(0, MAX_CANDIDATES_TO_SCORE);
  }

  private scoreCandidates(input: {
    candidateIndexes: number[];
    context: DictionarySearchContext;
    hskLevel?: number;
  }): Array<{
    entry: IndexedDictionaryEntry;
    score: number;
    matchType: DictionaryMatchType;
  }> {
    const scored: Array<{
      entry: IndexedDictionaryEntry;
      score: number;
      matchType: DictionaryMatchType;
    }> = [];

    for (const index of input.candidateIndexes) {
      const entry = this.entries[index];
      if (!entry) {
        continue;
      }

      if (
        input.hskLevel != null &&
        (entry.hskLevel == null || entry.hskLevel !== input.hskLevel)
      ) {
        continue;
      }

      const scoredCandidate = this.scoreEntry(entry, input.context);
      if (!scoredCandidate) {
        continue;
      }

      scored.push({
        entry,
        score: scoredCandidate.score,
        matchType: scoredCandidate.matchType,
      });
    }

    scored.sort((left, right) => {
      const leftHsk = left.entry.hskLevel;
      const rightHsk = right.entry.hskLevel;

      if (leftHsk == null && rightHsk != null) {
        return 1;
      }

      if (leftHsk != null && rightHsk == null) {
        return -1;
      }

      if (leftHsk != null && rightHsk != null && leftHsk !== rightHsk) {
        return leftHsk - rightHsk;
      }

      if (right.score !== left.score) {
        return right.score - left.score;
      }

      if (left.entry.simplified.length !== right.entry.simplified.length) {
        return left.entry.simplified.length - right.entry.simplified.length;
      }

      return left.entry.simplified.localeCompare(
        right.entry.simplified,
        "zh-Hans-CN",
      );
    });

    return scored;
  }

  private scoreEntry(
    entry: IndexedDictionaryEntry,
    context: DictionarySearchContext,
  ): { score: number; matchType: DictionaryMatchType } | null {
    let score = 0;
    let priority = 0;
    let matchType: DictionaryMatchType = "fuzzy";

    const setMatchType = (
      candidate: DictionaryMatchType,
      candidatePriority: number,
      boost: number,
    ) => {
      score += boost;
      if (candidatePriority > priority) {
        priority = candidatePriority;
        matchType = candidate;
      }
    };

    if (context.containsChinese && context.queryChinese) {
      const simplified = normalizeChinese(entry.simplified);
      const traditional = normalizeChinese(entry.traditional);

      if (
        simplified === context.queryChinese ||
        traditional === context.queryChinese
      ) {
        setMatchType("exact-hanzi", 8, 1500);
      } else if (
        simplified.startsWith(context.queryChinese) ||
        traditional.startsWith(context.queryChinese)
      ) {
        setMatchType("exact-hanzi", 7, 1100);
      } else if (
        simplified.includes(context.queryChinese) ||
        traditional.includes(context.queryChinese)
      ) {
        setMatchType("fuzzy", 1, 520);
      }
    }

    if (context.queryPinyinNumberedCompact) {
      if (entry.pinyinNumberedCompact === context.queryPinyinNumberedCompact) {
        setMatchType("exact-pinyin", 7, 1300);
      } else if (
        entry.pinyinNumberedCompact.startsWith(
          context.queryPinyinNumberedCompact,
        )
      ) {
        setMatchType("partial-pinyin", 4, 700);
      }
    }

    if (context.queryPinyinBaseCompact) {
      if (entry.pinyinToneAgnosticCompact === context.queryPinyinBaseCompact) {
        setMatchType("tone-agnostic", 6, 980);
      } else if (
        entry.pinyinToneAgnosticCompact.startsWith(
          context.queryPinyinBaseCompact,
        )
      ) {
        setMatchType("partial-pinyin", 4, 640);
      } else if (
        entry.pinyinToneAgnosticCompact.includes(context.queryPinyinBaseCompact)
      ) {
        setMatchType("partial-pinyin", 4, 430);
      }
    }

    if (
      context.queryInitials.length >= 2 &&
      entry.pinyinInitials.startsWith(context.queryInitials)
    ) {
      setMatchType("pinyin-initials", 5, 820);
    }

    if (context.queryEnglish) {
      for (const definition of entry.englishNormalized) {
        if (definition === context.queryEnglish) {
          setMatchType("english-exact", 3, 1180);
          continue;
        }

        if (definition.startsWith(context.queryEnglish)) {
          setMatchType("english-prefix", 2, 840);
          continue;
        }

        if (definition.includes(context.queryEnglish)) {
          setMatchType("fuzzy", 1, 300);
        }
      }
    }

    if (score <= 0) {
      return null;
    }

    if (entry.hskLevel != null) {
      score += 500;
      score += Math.max(0, 120 - entry.hskLevel * 15);
    }

    return {
      score,
      matchType,
    };
  }

  private buildSearchCacheKey(input: {
    query: string;
    limit: number;
    hskLevel?: number;
  }): string {
    const normalizedQuery = input.query.toLowerCase();
    const hskPart = input.hskLevel != null ? String(input.hskLevel) : "all";

    return `dictionary:memory:${input.limit}:${hskPart}:${normalizedQuery}`;
  }
}
