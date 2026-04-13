import "reflect-metadata";
import { constants as fsConstants } from "node:fs";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import ccCedict from "cc-cedict";
import mongoose from "mongoose";
import { connectDB } from "../src/lib/db.js";
import { VocabularyModel } from "../src/app/modules/vocabulary/vocabulary.model.js";

type RawDictionaryEntry = Record<string, unknown>;
type CedictRow = [string, string, string, string | string[], ...Array<unknown>];

type DictionarySourceLoadResult = {
  rows: unknown[];
  sourceLabel: string;
};

type ScriptOptions = {
  inputPath?: string;
  outputPath: string;
  levelMin: number;
  levelMax: number;
  dryRun: boolean;
};

type MappedDictionaryEntry = {
  id: string;
  traditional: string;
  simplified: string;
  pinyinNumbered: string;
  englishDefinitions: string[];
  hskLevel: number | null;
  hsk: number | null;
};

type VocabularyLevelRow = {
  titleZh: string;
  level: number;
};

type VocabularyInjectionAggregateRow = {
  _id: string;
  level: number;
  pinyin?: string;
  titleEn?: string;
};

type VocabularyInjectionRow = {
  word: string;
  level: number;
  pinyinNumbered: string;
  englishDefinitions: string[];
};

const NON_CHINESE_SPACE_PATTERN = /\s+/g;
const NON_PINYIN_PATTERN = /[^a-z0-9\s]/g;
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

function normalizeWhitespace(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

function normalizeChinese(input: string): string {
  return input.trim().replace(NON_CHINESE_SPACE_PATTERN, "");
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

function readArg(flag: string): string | undefined {
  const directIndex = process.argv.findIndex((value) => value === flag);
  if (directIndex >= 0) {
    const nextValue = process.argv[directIndex + 1];
    return nextValue && !nextValue.startsWith("--") ? nextValue : undefined;
  }

  const inline = process.argv.find((value) => value.startsWith(`${flag}=`));
  if (!inline) {
    return undefined;
  }

  const [, value] = inline.split("=", 2);
  return value;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag) || process.argv.includes(`--${flag}`);
}

function parsePositiveNumber(
  value: string | undefined,
  fallback: number,
): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.trunc(parsed);
}

function resolvePathFromCwd(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(process.cwd(), value);
}

async function canReadFile(filePath: string): Promise<boolean> {
  try {
    await access(filePath, fsConstants.R_OK);
    return true;
  } catch {
    return false;
  }
}

function extractRowsFromParsedJson(parsed: unknown): unknown[] {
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

async function loadDictionaryRows(
  inputPath?: string,
): Promise<DictionarySourceLoadResult> {
  if (!inputPath) {
    return {
      rows: (ccCedict.data.all as CedictRow[]) ?? [],
      sourceLabel: "cc-cedict",
    };
  }

  if (!(await canReadFile(inputPath))) {
    throw new Error(
      `Dictionary input file not found or unreadable: ${inputPath}`,
    );
  }

  const raw = await readFile(inputPath, "utf8");
  const parsed = JSON.parse(raw) as unknown;
  const rows = extractRowsFromParsedJson(parsed);

  if (rows.length === 0) {
    throw new Error("Dictionary JSON contains no usable rows");
  }

  return {
    rows,
    sourceLabel: inputPath,
  };
}

async function loadHskVocabularyMap(options: {
  levelMin: number;
  levelMax: number;
}): Promise<Map<string, number>> {
  const hskByWord = new Map<string, number>();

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
        "courseDoc.level": { $gte: options.levelMin, $lte: options.levelMax },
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

  return hskByWord;
}

async function loadHskVocabularyRowsForInjection(options: {
  levelMin: number;
  levelMax: number;
}): Promise<VocabularyInjectionRow[]> {
  const rows = await VocabularyModel.aggregate<VocabularyInjectionAggregateRow>([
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
        "courseDoc.level": { $gte: options.levelMin, $lte: options.levelMax },
      },
    },
    {
      $group: {
        _id: "$titleZh",
        level: { $min: "$courseDoc.level" },
        pinyin: { $first: "$pinyin" },
        titleEn: { $first: "$titleEn" },
      },
    },
  ]).exec();

  const injectedRows: VocabularyInjectionRow[] = [];

  for (const row of rows) {
    const word = normalizeChinese(typeof row._id === "string" ? row._id : "");
    const level = toOptionalNumber(row.level);

    if (!word || level == null) {
      continue;
    }

    const pinyinNumbered = normalizePinyinNumbered(
      typeof row.pinyin === "string" ? row.pinyin : "",
    );
    const englishCandidate =
      typeof row.titleEn === "string" ? row.titleEn.trim() : "";
    const englishDefinitions = uniqueStrings([
      englishCandidate || `HSK ${level} vocabulary`,
    ]);

    injectedRows.push({
      word,
      level,
      pinyinNumbered,
      englishDefinitions,
    });
  }

  injectedRows.sort(
    (left, right) =>
      left.level - right.level ||
      left.word.localeCompare(right.word, "zh-Hans-CN"),
  );

  return injectedRows;
}

function resolveMappedHskLevel(input: {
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

function normalizeRowToMappedEntry(input: {
  row: unknown;
  rowIndex: number;
  hskByWord: Map<string, number>;
}): {
  entry: MappedDictionaryEntry;
  sourceHadHsk: boolean;
  mappedFromDb: boolean;
} | null {
  const { row, rowIndex, hskByWord } = input;

  if (Array.isArray(row)) {
    const traditional = String(row[0] ?? "").trim();
    const simplified = String(row[1] ?? "").trim();
    const pinyinRaw = String(row[2] ?? "").trim();
    const englishDefinitions = normalizeEnglishDefinitions(row[3]);

    if ((!simplified && !traditional) || englishDefinitions.length === 0) {
      return null;
    }

    const explicitHsk = toOptionalNumber(row[4]);
    const mappedHsk =
      explicitHsk ??
      resolveMappedHskLevel({
        simplified: simplified || traditional,
        traditional: traditional || simplified,
        hskByWord,
      });

    return {
      entry: {
        id: String(rowIndex + 1),
        traditional: traditional || simplified,
        simplified: simplified || traditional,
        pinyinNumbered: normalizePinyinNumbered(pinyinRaw),
        englishDefinitions,
        hskLevel: mappedHsk,
        hsk: mappedHsk,
      },
      sourceHadHsk: explicitHsk != null,
      mappedFromDb: explicitHsk == null && mappedHsk != null,
    };
  }

  if (!row || typeof row !== "object") {
    return null;
  }

  const objectRow = row as RawDictionaryEntry;

  const simplified = readStringField(objectRow, [
    "simplified",
    "chinese",
    "hanzi",
    "word",
    "simplifiedChinese",
  ]);
  const traditional =
    readStringField(objectRow, ["traditional", "traditionalChinese"]) ??
    simplified;

  if (!simplified && !traditional) {
    return null;
  }

  const pinyinTone =
    readStringField(objectRow, [
      "pinyin_tone",
      "pinyinTone",
      "pinyin",
      "pinyinMarked",
    ]) ?? "";
  const pinyinNumberedRaw =
    readStringField(objectRow, [
      "pinyin_numbered",
      "pinyinNumbered",
      "pinyinNumeric",
    ]) ?? pinyinTone;

  const englishDefinitions = readEnglishField(objectRow);
  if (englishDefinitions.length === 0) {
    return null;
  }

  const explicitHsk = toOptionalNumber(
    objectRow.hskLevel ?? objectRow.hsk ?? objectRow.level,
  );
  const mappedHsk =
    explicitHsk ??
    resolveMappedHskLevel({
      simplified: simplified ?? traditional ?? "",
      traditional: traditional ?? simplified ?? "",
      hskByWord,
    });

  const id = readStringField(objectRow, ["id", "_id"]) ?? String(rowIndex + 1);

  return {
    entry: {
      id,
      traditional: traditional ?? simplified ?? "",
      simplified: simplified ?? traditional ?? "",
      pinyinNumbered: normalizePinyinNumbered(pinyinNumberedRaw),
      englishDefinitions,
      hskLevel: mappedHsk,
      hsk: mappedHsk,
    },
    sourceHadHsk: explicitHsk != null,
    mappedFromDb: explicitHsk == null && mappedHsk != null,
  };
}

function resolveScriptOptions(): ScriptOptions {
  const inputArg =
    readArg("--input") ??
    readArg("input") ??
    process.env.DICTIONARY_JSON_PATH?.trim() ??
    "";

  const outputArg =
    readArg("--output") ??
    readArg("output") ??
    process.env.DICTIONARY_JSON_OUTPUT_PATH?.trim() ??
    "";

  const inputPath = inputArg ? resolvePathFromCwd(inputArg) : undefined;

  const defaultOutputPath = inputPath
    ? path.join(
        path.dirname(inputPath),
        `${path.parse(inputPath).name}.hsk-mapped.json`,
      )
    : path.resolve(process.cwd(), "data/dictionary.hsk-mapped.json");

  const outputPath = outputArg
    ? resolvePathFromCwd(outputArg)
    : defaultOutputPath;

  const levelMin = parsePositiveNumber(
    readArg("--level-min") ??
      readArg("level-min") ??
      process.env.DICTIONARY_HSK_LEVEL_MIN,
    1,
  );
  const levelMax = parsePositiveNumber(
    readArg("--level-max") ??
      readArg("level-max") ??
      process.env.DICTIONARY_HSK_LEVEL_MAX,
    9,
  );

  const resolvedLevelMin = Math.min(levelMin, levelMax);
  const resolvedLevelMax = Math.max(levelMin, levelMax);

  const dryRun =
    hasFlag("--dry-run") ||
    hasFlag("dry-run") ||
    process.env.DICTIONARY_HSK_MAP_DRY_RUN === "1";

  return {
    inputPath,
    outputPath,
    levelMin: resolvedLevelMin,
    levelMax: resolvedLevelMax,
    dryRun,
  };
}

async function run(): Promise<void> {
  const options = resolveScriptOptions();

  console.info("Dictionary HSK mapping builder");
  console.info(`Mode: ${options.dryRun ? "DRY RUN" : "WRITE"}`);
  console.info(
    `Source: ${options.inputPath ? options.inputPath : "cc-cedict (bundled)"}`,
  );
  console.info(`Output: ${options.outputPath}`);
  console.info(
    `HSK level range from DB: ${options.levelMin}-${options.levelMax}`,
  );

  await connectDB();

  const { rows, sourceLabel } = await loadDictionaryRows(options.inputPath);
  const hskByWord = await loadHskVocabularyMap({
    levelMin: options.levelMin,
    levelMax: options.levelMax,
  });
  const vocabularyRowsForInjection = await loadHskVocabularyRowsForInjection({
    levelMin: options.levelMin,
    levelMax: options.levelMax,
  });

  const mappedEntries: MappedDictionaryEntry[] = [];
  const dedupe = new Set<string>();

  let sourceHadHsk = 0;
  let mappedFromDb = 0;
  let unmapped = 0;
  let skippedRows = 0;
  let injectedFromDbMissingWords = 0;

  for (let index = 0; index < rows.length; index += 1) {
    const normalized = normalizeRowToMappedEntry({
      row: rows[index],
      rowIndex: index,
      hskByWord,
    });

    if (!normalized) {
      skippedRows += 1;
      continue;
    }

    const dedupeKey = `${normalized.entry.simplified}::${normalized.entry.traditional}::${normalized.entry.pinyinNumbered}::${normalized.entry.englishDefinitions[0] ?? ""}`;
    if (dedupe.has(dedupeKey)) {
      continue;
    }

    dedupe.add(dedupeKey);

    if (normalized.sourceHadHsk) {
      sourceHadHsk += 1;
    } else if (normalized.mappedFromDb) {
      mappedFromDb += 1;
    } else {
      unmapped += 1;
    }

    mappedEntries.push(normalized.entry);
  }

  const dictionaryWords = new Set<string>();
  for (const entry of mappedEntries) {
    const simplified = normalizeChinese(entry.simplified);
    const traditional = normalizeChinese(entry.traditional);

    if (simplified) {
      dictionaryWords.add(simplified);
    }

    if (traditional) {
      dictionaryWords.add(traditional);
    }
  }

  let nextSyntheticId = 1;
  for (const row of vocabularyRowsForInjection) {
    if (dictionaryWords.has(row.word)) {
      continue;
    }

    mappedEntries.push({
      id: `db-vocab-${nextSyntheticId}`,
      simplified: row.word,
      traditional: row.word,
      pinyinNumbered: row.pinyinNumbered,
      englishDefinitions: row.englishDefinitions,
      hskLevel: row.level,
      hsk: row.level,
    });

    dictionaryWords.add(row.word);
    injectedFromDbMissingWords += 1;
    nextSyntheticId += 1;
  }

  const outputPayload = {
    meta: {
      generatedAt: new Date().toISOString(),
      source: sourceLabel,
      totalInputRows: rows.length,
      totalOutputRows: mappedEntries.length,
      skippedRows,
      sourceHadHsk,
      mappedFromDb,
      unmapped,
      injectedFromDbMissingWords,
      dbMappedVocabularyWords: hskByWord.size,
      dbVocabularyRowsForInjection: vocabularyRowsForInjection.length,
      dbLevelRange: {
        min: options.levelMin,
        max: options.levelMax,
      },
    },
    entries: mappedEntries,
  };

  console.info("Mapping summary");
  console.info(`- Input rows: ${rows.length}`);
  console.info(`- Output rows: ${mappedEntries.length}`);
  console.info(`- Rows skipped: ${skippedRows}`);
  console.info(`- Source already mapped: ${sourceHadHsk}`);
  console.info(`- Newly mapped from DB: ${mappedFromDb}`);
  console.info(`- Injected missing DB words: ${injectedFromDbMissingWords}`);
  console.info(`- Still unmapped: ${unmapped}`);

  if (options.dryRun) {
    console.info("Dry run completed; no file was written.");
    return;
  }

  await mkdir(path.dirname(options.outputPath), { recursive: true });
  await writeFile(
    options.outputPath,
    `${JSON.stringify(outputPayload, null, 2)}\n`,
    "utf8",
  );

  console.info(`Mapped dictionary JSON written to: ${options.outputPath}`);
}

run()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[error] ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
