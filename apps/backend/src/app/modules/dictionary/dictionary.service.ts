import ccCedict from "cc-cedict";
import { injectable } from "tsyringe";
import { CourseModel } from "@/app/modules/course/course.model.js";
import { VocabularyModel } from "@/app/modules/vocabulary/vocabulary.model.js";
import { getCachedJson, setCachedJson } from "@/lib/cache.js";
import AppError from "@/lib/errors/AppError.js";
import logger from "@/lib/logger.js";
import type {
  IDictionaryEntry,
  IDictionaryReindexResult,
  IDictionarySearchItem,
  IDictionarySearchParams,
  IDictionarySearchResponse,
} from "./dictionary.interface.js";
import {
  buildQueryLookupTokens,
  buildSearchTokens,
  escapeRegex,
  normalizeDictionaryQuery,
  scoreDictionaryEntry,
  type NormalizedDictionaryQuery,
} from "./dictionary.search.js";

type CedictRow = [
  string,
  string,
  string,
  string | string[],
  number[],
  number[],
];

type DictionaryCandidate = IDictionaryEntry & { _id: string };
type DictionaryLookupTokens = ReturnType<typeof buildQueryLookupTokens>;

type CandidateCollector = {
  candidateMap: Map<string, DictionaryCandidate>;
  hskLevel?: number;
  remaining: number;
};

type DictionaryIndexes = {
  simplified: Map<string, string[]>;
  traditional: Map<string, string[]>;
  simplifiedPrefix: Map<string, string[]>;
  traditionalPrefix: Map<string, string[]>;
  exact: Map<string, string[]>;
  exactPrefix: Map<string, string[]>;
  toneAgnostic: Map<string, string[]>;
  initials: Map<string, string[]>;
  partial: Map<string, string[]>;
  english: Map<string, string[]>;
};

const PREFIX_INDEX_MAX_LENGTH = 6;

@injectable()
export class DictionaryService {
  private bootstrapPromise: Promise<IDictionaryReindexResult> | null = null;
  private isIndexed = false;
  private cedictRowCount = 0;
  private candidates: DictionaryCandidate[] = [];
  private candidateById = new Map<string, DictionaryCandidate>();
  private indexes: DictionaryIndexes = this.createEmptyIndexes();

  async search(
    params: IDictionarySearchParams,
  ): Promise<IDictionarySearchResponse> {
    const startedAt = Date.now();
    const query = params.query.trim();

    if (!query) {
      throw new AppError(400, "Search query is required");
    }

    await this.ensureDictionaryIndexed();

    const normalizedQuery = normalizeDictionaryQuery(query);
    const cacheKey = this.buildCacheKey({
      query: normalizedQuery.rawLower,
      limit: params.limit,
      hskLevel: params.hskLevel,
    });

    const cached = await getCachedJson<IDictionarySearchResponse>(cacheKey);

    if (cached) {
      return {
        ...cached.value,
        source: cached.source === "redis" ? "redis-cache" : "memory-cache",
        durationMs: Date.now() - startedAt,
      };
    }

    const lookupTokens = buildQueryLookupTokens(normalizedQuery);
    const targetCandidateCount = Math.max(
      params.limit * 10,
      normalizedQuery.isLikelyEnglish ? 90 : 70,
    );
    const exactCandidateLimit = Math.min(
      targetCandidateCount,
      normalizedQuery.isLikelyEnglish ? 120 : 90,
    );
    const indexedFuzzyLimit = Math.max(
      targetCandidateCount,
      normalizedQuery.isLikelyEnglish ? 120 : 90,
    );
    const broadFallbackLimit = Math.min(72, Math.max(params.limit * 5, 36));

    const candidateMap = new Map<string, DictionaryCandidate>();

    this.collectExactCandidates({
      candidateMap,
      hskLevel: params.hskLevel,
      lookupTokens,
      normalizedQuery,
      limit: exactCandidateLimit,
    });

    if (candidateMap.size < targetCandidateCount) {
      this.collectIndexedFuzzyCandidates({
        candidateMap,
        hskLevel: params.hskLevel,
        lookupTokens,
        normalizedQuery,
        limit: indexedFuzzyLimit,
      });
    }

    if (candidateMap.size < params.limit) {
      this.collectBroadFallbackCandidates({
        candidateMap,
        hskLevel: params.hskLevel,
        lookupTokens,
        normalizedQuery,
        limit: broadFallbackLimit,
      });
    }

    const scoredItems = Array.from(candidateMap.values())
      .map((candidate) => ({
        candidate,
        ...scoreDictionaryEntry(candidate, normalizedQuery),
      }))
      .sort((left, right) => {
        if (right.score !== left.score) {
          return right.score - left.score;
        }

        if (
          left.candidate.simplified.length !== right.candidate.simplified.length
        ) {
          return (
            left.candidate.simplified.length - right.candidate.simplified.length
          );
        }

        return left.candidate.simplified.localeCompare(
          right.candidate.simplified,
          "zh-Hans-CN",
        );
      });

    const items: IDictionarySearchItem[] = scoredItems
      .slice(0, params.limit)
      .map(({ candidate, score, matchType }) => ({
        id: candidate._id,
        traditional: candidate.traditional,
        simplified: candidate.simplified,
        pinyinNumbered: candidate.pinyinNumbered,
        pinyinToneAgnostic: candidate.pinyinToneAgnostic,
        englishDefinitions: candidate.englishDefinitions,
        hskLevel: candidate.hskLevel,
        score,
        matchType,
      }));

    const response: IDictionarySearchResponse = {
      query,
      limit: params.limit,
      hskLevel: params.hskLevel,
      source: "database",
      durationMs: Date.now() - startedAt,
      totalCandidates: candidateMap.size,
      totalIndexedEntries: this.candidates.length,
      items,
    };

    await setCachedJson(cacheKey, response);

    return response;
  }

  async reindex(force = true): Promise<IDictionaryReindexResult> {
    if (!force && this.bootstrapPromise) {
      return this.bootstrapPromise;
    }

    if (this.bootstrapPromise) {
      return this.bootstrapPromise;
    }

    if (!force && this.isIndexed) {
      return {
        totalRows: this.cedictRowCount || this.candidates.length,
        processedRows: 0,
        insertedRows: 0,
        skippedDuplicateRows: 0,
        hskMappedRows: 0,
        totalIndexedEntries: this.candidates.length,
        durationMs: 0,
      };
    }

    this.bootstrapPromise = this.performReindex().finally(() => {
      this.bootstrapPromise = null;
    });

    return this.bootstrapPromise;
  }

  private async ensureDictionaryIndexed(): Promise<void> {
    if (this.isIndexed && this.candidates.length > 0) {
      return;
    }

    await this.reindex(false);
  }

  private async performReindex(): Promise<IDictionaryReindexResult> {
    const startedAt = Date.now();
    const hskLevelMap = await this.loadHskLevelMap();
    const cedictRows = ccCedict.data.all as CedictRow[];

    const nextCandidates: DictionaryCandidate[] = [];
    const nextCandidateById = new Map<string, DictionaryCandidate>();
    const nextIndexes = this.createEmptyIndexes();

    let processedRows = 0;
    let insertedRows = 0;
    let skippedDuplicateRows = 0;
    let hskMappedRows = 0;

    const seenKeys = new Set<string>();

    for (const row of cedictRows) {
      const [traditionalRaw, simplifiedRaw, pinyinRaw, englishRaw] = row;

      const traditional = String(traditionalRaw ?? "").trim();
      const simplified = String(simplifiedRaw ?? "").trim();
      const pinyinNumbered = String(pinyinRaw ?? "").trim();

      if (!traditional || !simplified || !pinyinNumbered) {
        continue;
      }

      const duplicateKey = `${traditional}::${simplified}::${pinyinNumbered}`;
      if (seenKeys.has(duplicateKey)) {
        skippedDuplicateRows += 1;
        continue;
      }

      seenKeys.add(duplicateKey);

      const englishDefinitions = (
        Array.isArray(englishRaw) ? englishRaw : [englishRaw]
      )
        .map((definition) => String(definition).trim())
        .filter((definition) => definition.length > 0);

      const tokenized = buildSearchTokens({
        traditional,
        simplified,
        pinyinNumbered,
        englishDefinitions,
      });

      const hskLevel =
        hskLevelMap.get(simplified) ?? hskLevelMap.get(traditional) ?? null;

      if (hskLevel != null) {
        hskMappedRows += 1;
      }

      const entryId = String(nextCandidates.length + 1);
      const candidate: DictionaryCandidate = {
        _id: entryId,
        traditional,
        simplified,
        pinyinNumbered,
        pinyinToneAgnostic: tokenized.pinyinToneAgnostic,
        englishDefinitions,
        englishNormalized: tokenized.englishNormalized,
        hskLevel,
        searchTokens: {
          exact: tokenized.searchTokens.exact,
          toneAgnostic: tokenized.searchTokens.toneAgnostic,
          initials: tokenized.searchTokens.initials,
          partial: [],
          english: tokenized.searchTokens.english,
        },
      };

      nextCandidates.push(candidate);
      nextCandidateById.set(entryId, candidate);
      this.indexCandidate(
        nextIndexes,
        candidate,
        tokenized.searchTokens.partial,
      );

      processedRows += 1;
      insertedRows += 1;
    }

    this.candidates = nextCandidates;
    this.candidateById = nextCandidateById;
    this.indexes = nextIndexes;
    this.cedictRowCount = cedictRows.length;
    this.isIndexed = true;

    const result: IDictionaryReindexResult = {
      totalRows: cedictRows.length,
      processedRows,
      insertedRows,
      skippedDuplicateRows,
      hskMappedRows,
      totalIndexedEntries: nextCandidates.length,
      durationMs: Date.now() - startedAt,
    };

    logger.info(
      {
        totalRows: result.totalRows,
        processedRows: result.processedRows,
        insertedRows: result.insertedRows,
        skippedDuplicateRows: result.skippedDuplicateRows,
        hskMappedRows: result.hskMappedRows,
        totalIndexedEntries: result.totalIndexedEntries,
        durationMs: result.durationMs,
      },
      "CC-CEDICT dictionary index ready in memory",
    );

    return result;
  }

  private buildCacheKey(params: {
    query: string;
    limit: number;
    hskLevel?: number;
  }): string {
    const queryPart = encodeURIComponent(params.query);
    const hskPart = params.hskLevel ?? "all";
    return `dictionary:search:v4:${params.limit}:${hskPart}:${queryPart}`;
  }

  private collectExactCandidates(params: {
    candidateMap: Map<string, DictionaryCandidate>;
    hskLevel?: number;
    lookupTokens: DictionaryLookupTokens;
    normalizedQuery: NormalizedDictionaryQuery;
    limit: number;
  }): void {
    const { candidateMap, hskLevel, lookupTokens, normalizedQuery, limit } =
      params;
    const collector = this.createCollector(candidateMap, hskLevel, limit);

    if (normalizedQuery.containsChinese && normalizedQuery.raw) {
      this.collectFromIndex(
        this.indexes.simplified,
        [normalizedQuery.raw],
        collector,
      );
      this.collectFromIndex(
        this.indexes.traditional,
        [normalizedQuery.raw],
        collector,
      );
    }

    if (
      lookupTokens.exactTokens.length > 0 &&
      (normalizedQuery.containsChinese || normalizedQuery.isLikelyPinyin)
    ) {
      this.collectFromIndex(
        this.indexes.exact,
        lookupTokens.exactTokens.slice(0, 24),
        collector,
      );
    }

    if (lookupTokens.toneTokens.length > 0) {
      this.collectFromIndex(
        this.indexes.toneAgnostic,
        lookupTokens.toneTokens.slice(0, 16),
        collector,
      );
    }

    if (lookupTokens.initialsTokens.length > 0) {
      this.collectFromIndex(
        this.indexes.initials,
        lookupTokens.initialsTokens.slice(0, 8),
        collector,
      );
    }

    if (lookupTokens.englishTokens.length > 0) {
      this.collectFromIndex(
        this.indexes.english,
        lookupTokens.englishTokens.slice(0, 16),
        collector,
      );
    }
  }

  private collectIndexedFuzzyCandidates(params: {
    candidateMap: Map<string, DictionaryCandidate>;
    hskLevel?: number;
    lookupTokens: DictionaryLookupTokens;
    normalizedQuery: NormalizedDictionaryQuery;
    limit: number;
  }): void {
    const { candidateMap, hskLevel, lookupTokens, normalizedQuery, limit } =
      params;
    const collector = this.createCollector(candidateMap, hskLevel, limit);

    if (normalizedQuery.containsChinese && normalizedQuery.raw) {
      this.collectFromWordPrefixIndex({
        prefixIndex: this.indexes.simplifiedPrefix,
        wordField: "simplified",
        query: normalizedQuery.raw,
        collector,
      });

      this.collectFromWordPrefixIndex({
        prefixIndex: this.indexes.traditionalPrefix,
        wordField: "traditional",
        query: normalizedQuery.raw,
        collector,
      });
    }

    if (lookupTokens.englishTokens.length > 16) {
      this.collectFromIndex(
        this.indexes.english,
        lookupTokens.englishTokens.slice(16, 48),
        collector,
      );
    }

    if (
      normalizedQuery.isLikelyPinyin &&
      normalizedQuery.pinyinCompact.length >= 2
    ) {
      this.collectFromExactPrefix(normalizedQuery.pinyinCompact, collector);
    }

    if (
      lookupTokens.englishTokens.length > 0 &&
      normalizedQuery.isLikelyEnglish
    ) {
      const englishPrefix =
        normalizedQuery.englishWords[0] ??
        lookupTokens.englishTokens.find((token) => !token.includes(" ")) ??
        lookupTokens.englishTokens[0];

      if (englishPrefix && englishPrefix.length >= 2) {
        this.collectFromIndex(this.indexes.english, [englishPrefix], collector);
      }
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishNormalized.length >= 4
    ) {
      this.collectByEnglishSubstring(
        normalizedQuery.englishNormalized,
        collector,
      );
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishWords.length > 0
    ) {
      for (const word of normalizedQuery.englishWords.slice(0, 4)) {
        this.collectByEnglishWordBoundary(word, collector);
      }
    }
  }

  private collectBroadFallbackCandidates(params: {
    candidateMap: Map<string, DictionaryCandidate>;
    hskLevel?: number;
    lookupTokens: DictionaryLookupTokens;
    normalizedQuery: NormalizedDictionaryQuery;
    limit: number;
  }): void {
    const { candidateMap, hskLevel, lookupTokens, normalizedQuery, limit } =
      params;
    const collector = this.createCollector(candidateMap, hskLevel, limit);

    if (
      normalizedQuery.isLikelyPinyin &&
      normalizedQuery.pinyinCompact.length >= 3 &&
      lookupTokens.partialTokens.length > 0
    ) {
      this.collectFromIndex(
        this.indexes.partial,
        lookupTokens.partialTokens.slice(0, 16),
        collector,
      );
    }

    if (normalizedQuery.containsChinese && normalizedQuery.raw.length >= 2) {
      this.collectByChineseContains(normalizedQuery.raw, collector);
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishNormalized.length >= 4
    ) {
      this.collectByEnglishSubstring(
        normalizedQuery.englishNormalized,
        collector,
      );
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishWords.length > 0
    ) {
      for (const word of normalizedQuery.englishWords.slice(0, 2)) {
        this.collectByEnglishWordBoundary(word, collector);
      }
    }
  }

  private createCollector(
    candidateMap: Map<string, DictionaryCandidate>,
    hskLevel: number | undefined,
    limit: number,
  ): CandidateCollector {
    return {
      candidateMap,
      hskLevel,
      remaining: Math.max(0, limit),
    };
  }

  private addCandidate(
    candidateId: string,
    collector: CandidateCollector,
  ): void {
    if (collector.remaining <= 0 || collector.candidateMap.has(candidateId)) {
      return;
    }

    const candidate = this.candidateById.get(candidateId);

    if (!candidate) {
      return;
    }

    if (
      collector.hskLevel != null &&
      candidate.hskLevel !== collector.hskLevel
    ) {
      return;
    }

    collector.candidateMap.set(candidateId, candidate);
    collector.remaining -= 1;
  }

  private collectFromIndex(
    index: Map<string, string[]>,
    tokens: string[],
    collector: CandidateCollector,
  ): void {
    if (collector.remaining <= 0 || tokens.length === 0) {
      return;
    }

    const seenTokens = new Set<string>();

    for (const token of tokens) {
      if (collector.remaining <= 0) {
        return;
      }

      const normalizedToken = token.trim();

      if (!normalizedToken || seenTokens.has(normalizedToken)) {
        continue;
      }

      seenTokens.add(normalizedToken);

      const candidateIds = index.get(normalizedToken);

      if (!candidateIds) {
        continue;
      }

      for (const candidateId of candidateIds) {
        if (collector.remaining <= 0) {
          return;
        }

        this.addCandidate(candidateId, collector);
      }
    }
  }

  private collectFromWordPrefixIndex(params: {
    prefixIndex: Map<string, string[]>;
    wordField: "simplified" | "traditional";
    query: string;
    collector: CandidateCollector;
  }): void {
    const { prefixIndex, wordField, query, collector } = params;

    if (!query || collector.remaining <= 0) {
      return;
    }

    if (query.length <= PREFIX_INDEX_MAX_LENGTH) {
      this.collectFromIndex(prefixIndex, [query], collector);
      return;
    }

    const prefix = query.slice(0, PREFIX_INDEX_MAX_LENGTH);
    const candidateIds = prefixIndex.get(prefix);

    if (!candidateIds) {
      return;
    }

    for (const candidateId of candidateIds) {
      if (collector.remaining <= 0) {
        return;
      }

      const candidate = this.candidateById.get(candidateId);

      if (!candidate || !candidate[wordField].startsWith(query)) {
        continue;
      }

      this.addCandidate(candidateId, collector);
    }
  }

  private collectFromExactPrefix(
    prefixToken: string,
    collector: CandidateCollector,
  ): void {
    if (collector.remaining <= 0) {
      return;
    }

    const normalizedPrefix = prefixToken.toLowerCase().replace(/\s+/g, "");

    if (!normalizedPrefix || normalizedPrefix.length < 2) {
      return;
    }

    if (normalizedPrefix.length <= PREFIX_INDEX_MAX_LENGTH) {
      this.collectFromIndex(
        this.indexes.exactPrefix,
        [normalizedPrefix],
        collector,
      );
      return;
    }

    const fallbackPrefix = normalizedPrefix.slice(0, PREFIX_INDEX_MAX_LENGTH);
    const candidateIds = this.indexes.exactPrefix.get(fallbackPrefix);

    if (!candidateIds) {
      return;
    }

    for (const candidateId of candidateIds) {
      if (collector.remaining <= 0) {
        return;
      }

      const candidate = this.candidateById.get(candidateId);

      if (!candidate) {
        continue;
      }

      const hasMatch = candidate.searchTokens.exact.some((token) =>
        token.toLowerCase().replace(/\s+/g, "").startsWith(normalizedPrefix),
      );

      if (!hasMatch) {
        continue;
      }

      this.addCandidate(candidateId, collector);
    }
  }

  private collectByEnglishSubstring(
    value: string,
    collector: CandidateCollector,
  ): void {
    if (!value || collector.remaining <= 0) {
      return;
    }

    for (const candidate of this.candidates) {
      if (collector.remaining <= 0) {
        return;
      }

      const hasMatch = candidate.englishNormalized.some((definition) =>
        definition.includes(value),
      );

      if (hasMatch) {
        this.addCandidate(candidate._id, collector);
      }
    }
  }

  private collectByEnglishWordBoundary(
    word: string,
    collector: CandidateCollector,
  ): void {
    if (!word || collector.remaining <= 0) {
      return;
    }

    const pattern = new RegExp(`\\b${escapeRegex(word)}`, "i");

    for (const candidate of this.candidates) {
      if (collector.remaining <= 0) {
        return;
      }

      const hasMatch = candidate.englishNormalized.some((definition) =>
        pattern.test(definition),
      );

      if (hasMatch) {
        this.addCandidate(candidate._id, collector);
      }
    }
  }

  private collectByChineseContains(
    query: string,
    collector: CandidateCollector,
  ): void {
    if (!query || collector.remaining <= 0) {
      return;
    }

    if (query.length <= 4) {
      this.collectFromIndex(this.indexes.exact, [query], collector);
      return;
    }

    for (const candidate of this.candidates) {
      if (collector.remaining <= 0) {
        return;
      }

      if (
        candidate.simplified.includes(query) ||
        candidate.traditional.includes(query)
      ) {
        this.addCandidate(candidate._id, collector);
      }
    }
  }

  private createEmptyIndexes(): DictionaryIndexes {
    return {
      simplified: new Map<string, string[]>(),
      traditional: new Map<string, string[]>(),
      simplifiedPrefix: new Map<string, string[]>(),
      traditionalPrefix: new Map<string, string[]>(),
      exact: new Map<string, string[]>(),
      exactPrefix: new Map<string, string[]>(),
      toneAgnostic: new Map<string, string[]>(),
      initials: new Map<string, string[]>(),
      partial: new Map<string, string[]>(),
      english: new Map<string, string[]>(),
    };
  }

  private indexCandidate(
    indexes: DictionaryIndexes,
    candidate: DictionaryCandidate,
    partialTokens: string[],
  ): void {
    this.addIndexValue(indexes.simplified, candidate.simplified, candidate._id);
    this.addIndexValue(
      indexes.traditional,
      candidate.traditional,
      candidate._id,
    );

    this.addWordPrefixes(
      indexes.simplifiedPrefix,
      candidate.simplified,
      candidate._id,
    );
    this.addWordPrefixes(
      indexes.traditionalPrefix,
      candidate.traditional,
      candidate._id,
    );

    for (const token of candidate.searchTokens.exact) {
      this.addIndexValue(indexes.exact, token, candidate._id);
      this.addAsciiPrefixes(indexes.exactPrefix, token, candidate._id);
    }

    for (const token of candidate.searchTokens.toneAgnostic) {
      this.addIndexValue(indexes.toneAgnostic, token, candidate._id);
    }

    for (const token of candidate.searchTokens.initials) {
      this.addIndexValue(indexes.initials, token, candidate._id);
    }

    for (const token of partialTokens) {
      this.addIndexValue(indexes.partial, token, candidate._id);
    }

    for (const token of candidate.searchTokens.english) {
      this.addIndexValue(indexes.english, token, candidate._id);
    }
  }

  private addIndexValue(
    index: Map<string, string[]>,
    key: string,
    candidateId: string,
  ): void {
    if (!key) {
      return;
    }

    const list = index.get(key);

    if (list) {
      list.push(candidateId);
      return;
    }

    index.set(key, [candidateId]);
  }

  private addWordPrefixes(
    index: Map<string, string[]>,
    word: string,
    candidateId: string,
  ): void {
    const normalized = word.trim();

    if (!normalized) {
      return;
    }

    const chars = Array.from(normalized);
    const maxLength = Math.min(PREFIX_INDEX_MAX_LENGTH, chars.length);

    for (let size = 1; size <= maxLength; size += 1) {
      this.addIndexValue(index, chars.slice(0, size).join(""), candidateId);
    }
  }

  private addAsciiPrefixes(
    index: Map<string, string[]>,
    value: string,
    candidateId: string,
  ): void {
    const normalized = value.toLowerCase().replace(/\s+/g, "");

    if (!normalized || !/^[a-z0-9v]+$/.test(normalized)) {
      return;
    }

    const maxLength = Math.min(PREFIX_INDEX_MAX_LENGTH, normalized.length);

    for (let size = 2; size <= maxLength; size += 1) {
      this.addIndexValue(index, normalized.slice(0, size), candidateId);
    }
  }

  private async loadHskLevelMap(): Promise<Map<string, number>> {
    const [courseRows, vocabularyRows] = await Promise.all([
      CourseModel.find({}, { _id: 1, level: 1 })
        .lean<Array<{ _id: unknown; level: number }>>()
        .exec(),
      VocabularyModel.find({}, { course: 1, titleZh: 1 })
        .lean<Array<{ course: unknown; titleZh: string }>>()
        .exec(),
    ]);

    const courseLevelMap = new Map<string, number>();

    for (const course of courseRows) {
      courseLevelMap.set(String(course._id), course.level);
    }

    const hskLevelMap = new Map<string, number>();

    for (const vocabularyRow of vocabularyRows) {
      const level = courseLevelMap.get(String(vocabularyRow.course));
      const word = String(vocabularyRow.titleZh ?? "").trim();

      if (!word || level == null) {
        continue;
      }

      const existing = hskLevelMap.get(word);
      if (existing == null || level < existing) {
        hskLevelMap.set(word, level);
      }
    }

    return hskLevelMap;
  }
}
