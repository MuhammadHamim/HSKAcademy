import ccCedict from "cc-cedict";
import { inject, injectable } from "tsyringe";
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
import { DictionaryRepository } from "./dictionary.repository.js";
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

type DictionaryCandidate = IDictionaryEntry & { _id: unknown };
type DictionaryLookupTokens = ReturnType<typeof buildQueryLookupTokens>;

@injectable()
export class DictionaryService {
  private bootstrapPromise: Promise<IDictionaryReindexResult> | null = null;
  private isIndexed = false;

  constructor(
    @inject(DictionaryRepository)
    private readonly repository: DictionaryRepository,
  ) {}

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
    const hskFilter: Record<string, unknown> =
      params.hskLevel != null ? { hskLevel: params.hskLevel } : {};

    const exactFilters = this.buildExactFilters(lookupTokens, normalizedQuery);
    const indexedFuzzyFilters = this.buildIndexedFuzzyFilters(
      lookupTokens,
      normalizedQuery,
    );
    const broadFallbackFilters = this.buildBroadFallbackFilters(
      lookupTokens,
      normalizedQuery,
    );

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

    await this.mergeCandidatesForFilters({
      candidateMap,
      hskFilter,
      filters: exactFilters,
      limit: exactCandidateLimit,
    });

    if (
      candidateMap.size < targetCandidateCount &&
      indexedFuzzyFilters.length > 0
    ) {
      await this.mergeCandidatesForFilters({
        candidateMap,
        hskFilter,
        filters: indexedFuzzyFilters,
        limit: indexedFuzzyLimit,
      });
    }

    if (candidateMap.size < params.limit && broadFallbackFilters.length > 0) {
      await this.mergeCandidatesForFilters({
        candidateMap,
        hskFilter,
        filters: broadFallbackFilters,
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
        id: String(candidate._id),
        traditional: candidate.traditional,
        simplified: candidate.simplified,
        pinyinNumbered: candidate.pinyinNumbered,
        pinyinToneAgnostic: candidate.pinyinToneAgnostic,
        englishDefinitions: candidate.englishDefinitions,
        hskLevel: candidate.hskLevel,
        score,
        matchType,
      }));

    const totalIndexedEntries = await this.repository.estimatedCount();

    const response: IDictionarySearchResponse = {
      query,
      limit: params.limit,
      hskLevel: params.hskLevel,
      source: "database",
      durationMs: Date.now() - startedAt,
      totalCandidates: candidateMap.size,
      totalIndexedEntries,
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

    this.bootstrapPromise = this.performReindex(force).finally(() => {
      this.bootstrapPromise = null;
    });

    return this.bootstrapPromise;
  }

  private async ensureDictionaryIndexed(): Promise<void> {
    if (this.isIndexed) {
      return;
    }

    const existingCount = await this.repository.estimatedCount();

    if (existingCount > 0) {
      this.isIndexed = true;
      return;
    }

    await this.reindex(true);
  }

  private async performReindex(
    force: boolean,
  ): Promise<IDictionaryReindexResult> {
    const startedAt = Date.now();
    const existingCount = await this.repository.estimatedCount();

    if (existingCount > 0 && !force) {
      this.isIndexed = true;
      return {
        totalRows: existingCount,
        processedRows: 0,
        insertedRows: 0,
        skippedDuplicateRows: 0,
        hskMappedRows: 0,
        totalIndexedEntries: existingCount,
        durationMs: Date.now() - startedAt,
      };
    }

    if (force && existingCount > 0) {
      await this.repository.clearAll();
    }

    const hskLevelMap = await this.loadHskLevelMap();
    const cedictRows = ccCedict.data.all as CedictRow[];

    let processedRows = 0;
    let insertedRows = 0;
    let skippedDuplicateRows = 0;
    let hskMappedRows = 0;

    const seenKeys = new Set<string>();
    const batch: IDictionaryEntry[] = [];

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

      batch.push({
        traditional,
        simplified,
        pinyinNumbered,
        pinyinToneAgnostic: tokenized.pinyinToneAgnostic,
        englishDefinitions,
        englishNormalized: tokenized.englishNormalized,
        hskLevel,
        searchTokens: tokenized.searchTokens,
      });

      processedRows += 1;

      if (batch.length >= 1000) {
        insertedRows += await this.repository.insertBatch(batch);
        batch.length = 0;
      }
    }

    if (batch.length > 0) {
      insertedRows += await this.repository.insertBatch(batch);
    }

    const totalIndexedEntries = await this.repository.estimatedCount();

    this.isIndexed = true;

    const result: IDictionaryReindexResult = {
      totalRows: cedictRows.length,
      processedRows,
      insertedRows,
      skippedDuplicateRows,
      hskMappedRows,
      totalIndexedEntries,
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
      "CC-CEDICT dictionary index ready",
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
    return `dictionary:search:v3:${params.limit}:${hskPart}:${queryPart}`;
  }

  private buildExactFilters(
    lookupTokens: DictionaryLookupTokens,
    normalizedQuery: NormalizedDictionaryQuery,
  ): Record<string, unknown>[] {
    const filters: Record<string, unknown>[] = [];

    if (normalizedQuery.containsChinese && normalizedQuery.raw) {
      filters.push({ simplified: normalizedQuery.raw });
      filters.push({ traditional: normalizedQuery.raw });
    }

    if (
      lookupTokens.exactTokens.length > 0 &&
      (normalizedQuery.containsChinese || normalizedQuery.isLikelyPinyin)
    ) {
      filters.push({
        "searchTokens.exact": { $in: lookupTokens.exactTokens.slice(0, 24) },
      });
    }

    if (lookupTokens.toneTokens.length > 0) {
      filters.push({
        "searchTokens.toneAgnostic": {
          $in: lookupTokens.toneTokens.slice(0, 16),
        },
      });
    }

    if (lookupTokens.initialsTokens.length > 0) {
      filters.push({
        "searchTokens.initials": {
          $in: lookupTokens.initialsTokens.slice(0, 8),
        },
      });
    }

    if (lookupTokens.englishTokens.length > 0) {
      filters.push({
        "searchTokens.english": {
          $in: lookupTokens.englishTokens.slice(0, 16),
        },
      });
    }

    return filters;
  }

  private buildIndexedFuzzyFilters(
    lookupTokens: DictionaryLookupTokens,
    normalizedQuery: NormalizedDictionaryQuery,
  ): Record<string, unknown>[] {
    const filters: Record<string, unknown>[] = [];

    if (normalizedQuery.containsChinese && normalizedQuery.raw) {
      const escaped = escapeRegex(normalizedQuery.raw);
      filters.push({ simplified: { $regex: `^${escaped}` } });
      filters.push({ traditional: { $regex: `^${escaped}` } });
    }

    if (lookupTokens.englishTokens.length > 16) {
      filters.push({
        "searchTokens.english": {
          $in: lookupTokens.englishTokens.slice(16, 48),
        },
      });
    }

    if (
      normalizedQuery.isLikelyPinyin &&
      normalizedQuery.pinyinCompact.length >= 2
    ) {
      filters.push({
        "searchTokens.exact": {
          $regex: `^${escapeRegex(normalizedQuery.pinyinCompact)}`,
        },
      });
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
        filters.push({
          "searchTokens.english": {
            $regex: `^${escapeRegex(englishPrefix)}`,
            $options: "i",
          },
        });
      }
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishNormalized.length >= 4
    ) {
      filters.push({
        englishNormalized: {
          $regex: escapeRegex(normalizedQuery.englishNormalized),
          $options: "i",
        },
      });
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishWords.length > 0
    ) {
      for (const word of normalizedQuery.englishWords.slice(0, 4)) {
        filters.push({
          englishNormalized: {
            $regex: `\\b${escapeRegex(word)}`,
            $options: "i",
          },
        });
      }
    }

    return filters;
  }

  private buildBroadFallbackFilters(
    lookupTokens: DictionaryLookupTokens,
    normalizedQuery: NormalizedDictionaryQuery,
  ): Record<string, unknown>[] {
    const filters: Record<string, unknown>[] = [];

    if (
      normalizedQuery.isLikelyPinyin &&
      normalizedQuery.pinyinCompact.length >= 3 &&
      lookupTokens.partialTokens.length > 0
    ) {
      filters.push({
        "searchTokens.partial": {
          $in: lookupTokens.partialTokens.slice(0, 16),
        },
      });
    }

    if (normalizedQuery.containsChinese && normalizedQuery.raw.length >= 2) {
      const escaped = escapeRegex(normalizedQuery.raw);
      filters.push({ simplified: { $regex: escaped, $options: "i" } });
      filters.push({ traditional: { $regex: escaped, $options: "i" } });
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishNormalized.length >= 4
    ) {
      filters.push({
        englishNormalized: {
          $regex: escapeRegex(normalizedQuery.englishNormalized),
          $options: "i",
        },
      });
    }

    if (
      normalizedQuery.isLikelyEnglish &&
      normalizedQuery.englishWords.length > 0
    ) {
      for (const word of normalizedQuery.englishWords.slice(0, 2)) {
        filters.push({
          englishNormalized: {
            $regex: `\\b${escapeRegex(word)}`,
            $options: "i",
          },
        });
      }
    }

    return filters;
  }

  private async mergeCandidatesForFilters(params: {
    candidateMap: Map<string, DictionaryCandidate>;
    hskFilter: Record<string, unknown>;
    filters: Record<string, unknown>[];
    limit: number;
  }): Promise<void> {
    const { candidateMap, hskFilter, filters, limit } = params;

    if (filters.length === 0 || limit <= 0) {
      return;
    }

    const query: Record<string, unknown> = {
      ...hskFilter,
      $or: filters,
    };
    const excludedIds = Array.from(candidateMap.keys());

    if (excludedIds.length > 0) {
      query._id = { $nin: excludedIds };
    }

    const candidates = await this.repository.findCandidates(query, limit);
    this.addCandidates(candidateMap, candidates);
  }

  private addCandidates(
    candidateMap: Map<string, DictionaryCandidate>,
    candidates: DictionaryCandidate[],
  ): void {
    for (const candidate of candidates) {
      const key = String(candidate._id);
      if (!candidateMap.has(key)) {
        candidateMap.set(key, candidate);
      }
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
