import ccCedict from "cc-cedict";
import { injectable } from "tsyringe";
import { CourseModel } from "@/app/modules/course/course.model.js";
import { VocabularyModel } from "@/app/modules/vocabulary/vocabulary.model.js";
import {
  getCachedJson,
  getRedisClientConnection,
  setCachedJson,
  type RedisConnection,
} from "@/lib/cache.js";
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
type DictionaryRuntimeBackend = "redis" | "memory";

type CandidateCollector = {
  candidateMap: Map<string, DictionaryCandidate>;
  hskLevel?: number;
  remaining: number;
};

type RedisCandidateCollector = {
  candidateIds: Set<string>;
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
  englishExact: Map<string, string[]>;
  englishWordBoundary: Map<string, string[]>;
  englishRelatedPrefix: Map<string, string[]>;
};

type RedisIndexName = keyof DictionaryIndexes;

type RedisDictionaryMeta = {
  status: string;
  totalRows: number;
  totalIndexedEntries: number;
};

const PREFIX_INDEX_MAX_LENGTH = 6;
const REDIS_INDEX_VERSION = "v6";
const REDIS_NAMESPACE = `dictionary:index:${REDIS_INDEX_VERSION}`;
const REDIS_META_HASH = `${REDIS_NAMESPACE}:meta`;
const REDIS_ENTRIES_HASH = `${REDIS_NAMESPACE}:entries`;
const REDIS_HASH_WRITE_BATCH_SIZE = 300;
const REDIS_HASH_READ_BATCH_SIZE = 120;
const ENGLISH_WORD_PATTERN = /[a-z0-9]+/g;
const ENGLISH_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "be",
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
  "with",
]);

const REDIS_INDEX_HASHES: Record<RedisIndexName, string> = {
  simplified: `${REDIS_NAMESPACE}:index:simplified`,
  traditional: `${REDIS_NAMESPACE}:index:traditional`,
  simplifiedPrefix: `${REDIS_NAMESPACE}:index:simplifiedPrefix`,
  traditionalPrefix: `${REDIS_NAMESPACE}:index:traditionalPrefix`,
  exact: `${REDIS_NAMESPACE}:index:exact`,
  exactPrefix: `${REDIS_NAMESPACE}:index:exactPrefix`,
  toneAgnostic: `${REDIS_NAMESPACE}:index:toneAgnostic`,
  initials: `${REDIS_NAMESPACE}:index:initials`,
  partial: `${REDIS_NAMESPACE}:index:partial`,
  englishExact: `${REDIS_NAMESPACE}:index:englishExact`,
  englishWordBoundary: `${REDIS_NAMESPACE}:index:englishWordBoundary`,
  englishRelatedPrefix: `${REDIS_NAMESPACE}:index:englishRelatedPrefix`,
};

@injectable()
export class DictionaryService {
  private bootstrapPromise: Promise<IDictionaryReindexResult> | null = null;
  private isIndexed = false;
  private cedictRowCount = 0;
  private totalIndexedEntries = 0;
  private runtimeBackend: DictionaryRuntimeBackend | null = null;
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
    const effectiveLimit =
      normalizedQuery.inputType === "english"
        ? Math.min(params.limit, 20)
        : params.limit;
    const cacheKey = this.buildCacheKey({
      query: normalizedQuery.rawLower,
      limit: effectiveLimit,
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
      effectiveLimit * 10,
      normalizedQuery.inputType === "english" ? 90 : 70,
    );
    const exactCandidateLimit = Math.min(
      targetCandidateCount,
      normalizedQuery.inputType === "english" ? 120 : 90,
    );
    const indexedFuzzyLimit = Math.max(
      targetCandidateCount,
      normalizedQuery.inputType === "english" ? 120 : 90,
    );
    const broadFallbackLimit = Math.min(72, Math.max(effectiveLimit * 5, 36));

    const candidateMap = await this.collectCandidatesForSearch({
      resultLimit: effectiveLimit,
      hskLevel: params.hskLevel,
      lookupTokens,
      normalizedQuery,
      targetCandidateCount,
      exactCandidateLimit,
      indexedFuzzyLimit,
      broadFallbackLimit,
    });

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
      .slice(0, effectiveLimit)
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
      limit: effectiveLimit,
      hskLevel: params.hskLevel,
      source: "database",
      durationMs: Date.now() - startedAt,
      totalCandidates: candidateMap.size,
      totalIndexedEntries: this.totalIndexedEntries,
      items,
    };

    await setCachedJson(cacheKey, response);

    return response;
  }

  async warmup(): Promise<{
    backend: DictionaryRuntimeBackend;
    totalIndexedEntries: number;
  }> {
    await this.ensureDictionaryIndexed();

    return {
      backend: this.runtimeBackend ?? "memory",
      totalIndexedEntries: this.totalIndexedEntries,
    };
  }

  async reindex(force = true): Promise<IDictionaryReindexResult> {
    if (!force && this.bootstrapPromise) {
      return this.bootstrapPromise;
    }

    if (this.bootstrapPromise) {
      return this.bootstrapPromise;
    }

    if (!force && this.isIndexed && this.totalIndexedEntries > 0) {
      return {
        totalRows: this.cedictRowCount || this.totalIndexedEntries,
        processedRows: 0,
        insertedRows: 0,
        skippedDuplicateRows: 0,
        hskMappedRows: 0,
        totalIndexedEntries: this.totalIndexedEntries,
        durationMs: 0,
      };
    }

    this.bootstrapPromise = this.performReindex().finally(() => {
      this.bootstrapPromise = null;
    });

    return this.bootstrapPromise;
  }

  private async ensureDictionaryIndexed(): Promise<void> {
    if (this.isIndexed && this.totalIndexedEntries > 0) {
      return;
    }

    const redis = await getRedisClientConnection();

    if (redis) {
      const meta = await this.readRedisMeta(redis);

      if (meta && meta.status === "ready" && meta.totalIndexedEntries > 0) {
        const isHealthy = await this.isRedisIndexHealthy(redis);

        if (!isHealthy) {
          logger.warn(
            {
              expectedIndexedEntries: meta.totalIndexedEntries,
            },
            "Dictionary Redis metadata is ready but index integrity check failed; rebuilding index",
          );
        } else {
          this.runtimeBackend = "redis";
          this.totalIndexedEntries = meta.totalIndexedEntries;
          this.cedictRowCount = meta.totalRows;
          this.isIndexed = true;
          return;
        }
      }
    }

    if (this.candidates.length > 0) {
      this.runtimeBackend = "memory";
      this.totalIndexedEntries = this.candidates.length;
      this.isIndexed = true;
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

    let persistedToRedis = false;
    const redis = await getRedisClientConnection();

    if (redis) {
      try {
        await this.persistRedisIndex(redis, {
          candidates: nextCandidates,
          indexes: nextIndexes,
          totalRows: cedictRows.length,
          processedRows,
          insertedRows,
          skippedDuplicateRows,
          hskMappedRows,
          startedAt,
        });
        persistedToRedis = true;
      } catch (error) {
        logger.warn(
          { error },
          "Failed to persist dictionary index to Redis, keeping memory backend",
        );
      }
    }

    if (persistedToRedis && redis) {
      const isHealthy = await this.isRedisIndexHealthy(redis);

      if (!isHealthy) {
        logger.warn(
          "Dictionary Redis index integrity probe failed after publish, using memory backend for this runtime",
        );
        persistedToRedis = false;
      }
    }

    if (persistedToRedis) {
      this.runtimeBackend = "redis";
      this.candidates = [];
      this.candidateById = new Map<string, DictionaryCandidate>();
      this.indexes = this.createEmptyIndexes();
    } else {
      this.runtimeBackend = "memory";
      this.candidates = nextCandidates;
      this.candidateById = nextCandidateById;
      this.indexes = nextIndexes;
    }

    this.cedictRowCount = cedictRows.length;
    this.totalIndexedEntries = nextCandidates.length;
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
        backend: this.runtimeBackend,
        totalRows: result.totalRows,
        processedRows: result.processedRows,
        insertedRows: result.insertedRows,
        skippedDuplicateRows: result.skippedDuplicateRows,
        hskMappedRows: result.hskMappedRows,
        totalIndexedEntries: result.totalIndexedEntries,
        durationMs: result.durationMs,
      },
      persistedToRedis
        ? "CC-CEDICT dictionary index published to Redis"
        : "CC-CEDICT dictionary index ready in memory",
    );

    return result;
  }

  private async collectCandidatesForSearch(params: {
    resultLimit: number;
    hskLevel?: number;
    lookupTokens: DictionaryLookupTokens;
    normalizedQuery: NormalizedDictionaryQuery;
    targetCandidateCount: number;
    exactCandidateLimit: number;
    indexedFuzzyLimit: number;
    broadFallbackLimit: number;
  }): Promise<Map<string, DictionaryCandidate>> {
    if (this.runtimeBackend === "redis") {
      const redis = await getRedisClientConnection();

      if (redis) {
        return this.collectRedisCandidates(redis, params);
      }

      logger.warn(
        "Dictionary Redis backend unavailable during search, switching to memory fallback",
      );

      if (this.candidates.length === 0) {
        await this.reindex(true);
      }

      if (this.runtimeBackend === "redis") {
        const retryRedis = await getRedisClientConnection();

        if (retryRedis) {
          return this.collectRedisCandidates(retryRedis, params);
        }
      }

      if (this.candidates.length === 0) {
        throw new AppError(503, "Dictionary index backend is unavailable");
      }

      this.runtimeBackend = "memory";
      this.totalIndexedEntries = this.candidates.length;
    }

    return this.collectMemoryCandidates(params);
  }

  private collectMemoryCandidates(params: {
    resultLimit: number;
    hskLevel?: number;
    lookupTokens: DictionaryLookupTokens;
    normalizedQuery: NormalizedDictionaryQuery;
    targetCandidateCount: number;
    exactCandidateLimit: number;
    indexedFuzzyLimit: number;
    broadFallbackLimit: number;
  }): Map<string, DictionaryCandidate> {
    const candidateMap = new Map<string, DictionaryCandidate>();

    this.collectExactCandidates({
      candidateMap,
      hskLevel: params.hskLevel,
      lookupTokens: params.lookupTokens,
      normalizedQuery: params.normalizedQuery,
      limit: params.exactCandidateLimit,
    });

    if (candidateMap.size < params.targetCandidateCount) {
      this.collectIndexedFuzzyCandidates({
        candidateMap,
        hskLevel: params.hskLevel,
        lookupTokens: params.lookupTokens,
        normalizedQuery: params.normalizedQuery,
        limit: params.indexedFuzzyLimit,
      });
    }

    const shouldRunBroadFallback =
      params.normalizedQuery.inputType === "english"
        ? candidateMap.size === 0
        : candidateMap.size < params.resultLimit;

    if (shouldRunBroadFallback) {
      this.collectBroadFallbackCandidates({
        candidateMap,
        hskLevel: params.hskLevel,
        lookupTokens: params.lookupTokens,
        normalizedQuery: params.normalizedQuery,
        limit: params.broadFallbackLimit,
      });
    }

    return candidateMap;
  }

  private async collectRedisCandidates(
    redis: RedisConnection,
    params: {
      resultLimit: number;
      hskLevel?: number;
      lookupTokens: DictionaryLookupTokens;
      normalizedQuery: NormalizedDictionaryQuery;
      targetCandidateCount: number;
      exactCandidateLimit: number;
      indexedFuzzyLimit: number;
      broadFallbackLimit: number;
    },
  ): Promise<Map<string, DictionaryCandidate>> {
    return this.collectRedisCandidatesInternal(redis, params, false);
  }

  private async collectRedisCandidatesInternal(
    redis: RedisConnection,
    params: {
      resultLimit: number;
      hskLevel?: number;
      lookupTokens: DictionaryLookupTokens;
      normalizedQuery: NormalizedDictionaryQuery;
      targetCandidateCount: number;
      exactCandidateLimit: number;
      indexedFuzzyLimit: number;
      broadFallbackLimit: number;
    },
    attemptedRepair: boolean,
  ): Promise<Map<string, DictionaryCandidate>> {
    const candidateIds = new Set<string>();

    await this.collectRedisExactCandidates(redis, {
      candidateIds,
      lookupTokens: params.lookupTokens,
      normalizedQuery: params.normalizedQuery,
      limit: params.exactCandidateLimit,
    });

    if (candidateIds.size < params.targetCandidateCount) {
      await this.collectRedisIndexedFuzzyCandidates(redis, {
        candidateIds,
        lookupTokens: params.lookupTokens,
        normalizedQuery: params.normalizedQuery,
        limit: params.indexedFuzzyLimit,
      });
    }

    const shouldRunBroadFallback =
      params.normalizedQuery.inputType === "english"
        ? candidateIds.size === 0
        : candidateIds.size < params.targetCandidateCount;

    if (shouldRunBroadFallback) {
      await this.collectRedisBroadFallbackCandidates(redis, {
        candidateIds,
        lookupTokens: params.lookupTokens,
        normalizedQuery: params.normalizedQuery,
        limit: params.broadFallbackLimit,
      });
    }

    const candidateMap = await this.loadRedisCandidatesByIds(
      redis,
      Array.from(candidateIds),
      params.hskLevel,
    );

    if (candidateIds.size > 0 && candidateMap.size === 0 && !attemptedRepair) {
      logger.warn(
        {
          candidateIds: candidateIds.size,
        },
        "Dictionary Redis index returned candidate ids but no candidate payloads; attempting self-heal reindex",
      );

      await this.reindex(true);

      if (this.runtimeBackend === "redis") {
        const retryRedis = await getRedisClientConnection();

        if (retryRedis) {
          return this.collectRedisCandidatesInternal(retryRedis, params, true);
        }
      }

      if (this.candidates.length > 0) {
        return this.collectMemoryCandidates({
          resultLimit: params.resultLimit,
          hskLevel: params.hskLevel,
          lookupTokens: params.lookupTokens,
          normalizedQuery: params.normalizedQuery,
          targetCandidateCount: params.targetCandidateCount,
          exactCandidateLimit: params.exactCandidateLimit,
          indexedFuzzyLimit: params.indexedFuzzyLimit,
          broadFallbackLimit: params.broadFallbackLimit,
        });
      }
    }

    return candidateMap;
  }

  private async collectRedisExactCandidates(
    redis: RedisConnection,
    params: {
      candidateIds: Set<string>;
      lookupTokens: DictionaryLookupTokens;
      normalizedQuery: NormalizedDictionaryQuery;
      limit: number;
    },
  ): Promise<void> {
    const { candidateIds, lookupTokens, normalizedQuery, limit } = params;
    const collector = this.createRedisCollector(candidateIds, limit);

    if (normalizedQuery.containsChinese && normalizedQuery.raw) {
      await this.collectFromRedisIndex(
        redis,
        "simplified",
        [normalizedQuery.raw],
        collector,
      );
      await this.collectFromRedisIndex(
        redis,
        "traditional",
        [normalizedQuery.raw],
        collector,
      );
    }

    if (
      lookupTokens.exactTokens.length > 0 &&
      (normalizedQuery.containsChinese || normalizedQuery.isLikelyPinyin)
    ) {
      await this.collectFromRedisIndex(
        redis,
        "exact",
        lookupTokens.exactTokens.slice(0, 24),
        collector,
      );
    }

    if (lookupTokens.toneTokens.length > 0) {
      await this.collectFromRedisIndex(
        redis,
        "toneAgnostic",
        lookupTokens.toneTokens.slice(0, 16),
        collector,
      );
    }

    if (lookupTokens.initialsTokens.length > 0) {
      await this.collectFromRedisIndex(
        redis,
        "initials",
        lookupTokens.initialsTokens.slice(0, 8),
        collector,
      );
    }

    if (
      normalizedQuery.inputType === "english" &&
      normalizedQuery.englishNormalized
    ) {
      await this.collectFromRedisIndex(
        redis,
        "englishExact",
        [normalizedQuery.englishNormalized],
        collector,
      );
    }
  }

  private async collectRedisIndexedFuzzyCandidates(
    redis: RedisConnection,
    params: {
      candidateIds: Set<string>;
      lookupTokens: DictionaryLookupTokens;
      normalizedQuery: NormalizedDictionaryQuery;
      limit: number;
    },
  ): Promise<void> {
    const { candidateIds, normalizedQuery, limit } = params;
    const collector = this.createRedisCollector(candidateIds, limit);

    if (normalizedQuery.containsChinese && normalizedQuery.raw) {
      await this.collectFromRedisWordPrefixIndex(
        redis,
        "simplifiedPrefix",
        normalizedQuery.raw,
        collector,
      );

      await this.collectFromRedisWordPrefixIndex(
        redis,
        "traditionalPrefix",
        normalizedQuery.raw,
        collector,
      );
    }

    if (
      normalizedQuery.isLikelyPinyin &&
      normalizedQuery.pinyinCompact.length >= 2
    ) {
      await this.collectFromRedisExactPrefix(
        redis,
        normalizedQuery.pinyinCompact,
        collector,
      );
    }

    if (
      normalizedQuery.inputType === "english" &&
      normalizedQuery.englishWords.length > 0
    ) {
      const lookupWords = this.buildEnglishLookupWords(
        normalizedQuery.englishWords,
      );

      if (lookupWords.length === 0) {
        return;
      }

      await this.collectFromRedisIndex(
        redis,
        "englishWordBoundary",
        lookupWords,
        collector,
      );
    }
  }

  private async collectRedisBroadFallbackCandidates(
    redis: RedisConnection,
    params: {
      candidateIds: Set<string>;
      lookupTokens: DictionaryLookupTokens;
      normalizedQuery: NormalizedDictionaryQuery;
      limit: number;
    },
  ): Promise<void> {
    const { candidateIds, lookupTokens, normalizedQuery, limit } = params;
    const collector = this.createRedisCollector(candidateIds, limit);

    if (
      normalizedQuery.isLikelyPinyin &&
      normalizedQuery.pinyinCompact.length >= 3 &&
      lookupTokens.partialTokens.length > 0
    ) {
      await this.collectFromRedisIndex(
        redis,
        "partial",
        lookupTokens.partialTokens.slice(0, 16),
        collector,
      );
    }

    if (normalizedQuery.containsChinese && normalizedQuery.raw.length >= 2) {
      await this.collectFromRedisIndex(
        redis,
        "exact",
        this.buildChineseLookupTokens(normalizedQuery.raw),
        collector,
      );
    }

    if (normalizedQuery.inputType === "english") {
      const fallbackTokens = this.buildEnglishFallbackTokens(
        this.buildEnglishLookupWords(normalizedQuery.englishWords),
      );

      if (fallbackTokens.length === 0) {
        return;
      }

      await this.collectFromRedisIndex(
        redis,
        "englishRelatedPrefix",
        fallbackTokens,
        collector,
      );
    }
  }

  private createRedisCollector(
    candidateIds: Set<string>,
    limit: number,
  ): RedisCandidateCollector {
    return {
      candidateIds,
      remaining: Math.max(0, limit),
    };
  }

  private addRedisCandidateId(
    candidateId: string,
    collector: RedisCandidateCollector,
  ): void {
    if (collector.remaining <= 0 || collector.candidateIds.has(candidateId)) {
      return;
    }

    collector.candidateIds.add(candidateId);
    collector.remaining -= 1;
  }

  private async collectFromRedisIndex(
    redis: RedisConnection,
    indexName: RedisIndexName,
    tokens: string[],
    collector: RedisCandidateCollector,
  ): Promise<void> {
    if (collector.remaining <= 0 || tokens.length === 0) {
      return;
    }

    const normalizedTokens = Array.from(
      new Set(tokens.map((token) => token.trim()).filter(Boolean)),
    );

    if (normalizedTokens.length === 0) {
      return;
    }

    const hashKey = REDIS_INDEX_HASHES[indexName];

    for (
      let chunkStart = 0;
      chunkStart < normalizedTokens.length && collector.remaining > 0;
      chunkStart += REDIS_HASH_READ_BATCH_SIZE
    ) {
      const chunk = normalizedTokens.slice(
        chunkStart,
        chunkStart + REDIS_HASH_READ_BATCH_SIZE,
      );
      const payloads = await redis.hmGet(hashKey, chunk);

      for (const payload of payloads) {
        if (collector.remaining <= 0) {
          return;
        }

        if (typeof payload !== "string" || !payload) {
          continue;
        }

        for (const candidateId of this.parseRedisIndexPayload(payload)) {
          if (collector.remaining <= 0) {
            return;
          }

          this.addRedisCandidateId(candidateId, collector);
        }
      }
    }
  }

  private async collectFromRedisWordPrefixIndex(
    redis: RedisConnection,
    indexName: "simplifiedPrefix" | "traditionalPrefix",
    query: string,
    collector: RedisCandidateCollector,
  ): Promise<void> {
    if (!query || collector.remaining <= 0) {
      return;
    }

    const chars = Array.from(query.trim());
    const prefix = chars.slice(0, PREFIX_INDEX_MAX_LENGTH).join("");

    if (!prefix) {
      return;
    }

    await this.collectFromRedisIndex(redis, indexName, [prefix], collector);
  }

  private async collectFromRedisExactPrefix(
    redis: RedisConnection,
    prefixToken: string,
    collector: RedisCandidateCollector,
  ): Promise<void> {
    if (collector.remaining <= 0) {
      return;
    }

    const normalizedPrefix = prefixToken.toLowerCase().replace(/\s+/g, "");

    if (!normalizedPrefix || normalizedPrefix.length < 2) {
      return;
    }

    const prefix =
      normalizedPrefix.length <= PREFIX_INDEX_MAX_LENGTH
        ? normalizedPrefix
        : normalizedPrefix.slice(0, PREFIX_INDEX_MAX_LENGTH);

    await this.collectFromRedisIndex(redis, "exactPrefix", [prefix], collector);
  }

  private async loadRedisCandidatesByIds(
    redis: RedisConnection,
    candidateIds: string[],
    hskLevel: number | undefined,
  ): Promise<Map<string, DictionaryCandidate>> {
    const candidateMap = new Map<string, DictionaryCandidate>();

    if (candidateIds.length === 0) {
      return candidateMap;
    }

    for (
      let chunkStart = 0;
      chunkStart < candidateIds.length;
      chunkStart += REDIS_HASH_READ_BATCH_SIZE
    ) {
      const chunk = candidateIds.slice(
        chunkStart,
        chunkStart + REDIS_HASH_READ_BATCH_SIZE,
      );

      if (chunk.length === 0) {
        continue;
      }

      const payloads = await redis.hmGet(REDIS_ENTRIES_HASH, chunk);

      for (let index = 0; index < chunk.length; index += 1) {
        const payload = payloads[index];

        if (typeof payload !== "string" || !payload) {
          continue;
        }

        try {
          const candidate = JSON.parse(payload) as DictionaryCandidate;

          if (!candidate._id) {
            candidate._id = chunk[index];
          }

          if (
            hskLevel != null &&
            candidate.hskLevel != null &&
            candidate.hskLevel !== hskLevel
          ) {
            continue;
          }

          if (hskLevel != null && candidate.hskLevel == null) {
            continue;
          }

          candidateMap.set(candidate._id, candidate);
        } catch {
          // Ignore malformed candidate payloads and continue serving search.
        }
      }
    }

    return candidateMap;
  }

  private async readRedisMeta(
    redis: RedisConnection,
  ): Promise<RedisDictionaryMeta | null> {
    try {
      const payload = await redis.hGetAll(REDIS_META_HASH);

      if (!payload || Object.keys(payload).length === 0) {
        return null;
      }

      return {
        status: payload.status ?? "unknown",
        totalRows: this.parseInt(payload.totalRows),
        totalIndexedEntries: this.parseInt(payload.totalIndexedEntries),
      };
    } catch (error) {
      logger.warn({ error }, "Dictionary Redis metadata read failed");
      return null;
    }
  }

  private async isRedisIndexHealthy(redis: RedisConnection): Promise<boolean> {
    try {
      const [entryProbe, hanziProbe, englishProbe] = await Promise.all([
        redis.hmGet(REDIS_ENTRIES_HASH, ["1"]),
        redis.hmGet(REDIS_INDEX_HASHES.simplified, ["你"]),
        redis.hmGet(REDIS_INDEX_HASHES.englishWordBoundary, ["hello"]),
      ]);

      const hasEntryPayload =
        typeof entryProbe[0] === "string" && entryProbe[0].length > 0;
      const hasHanziIndex =
        this.parseRedisIndexPayload(String(hanziProbe[0] ?? "")).length > 0;
      const hasEnglishIndex =
        this.parseRedisIndexPayload(String(englishProbe[0] ?? "")).length > 0;

      return hasEntryPayload && hasHanziIndex && hasEnglishIndex;
    } catch (error) {
      logger.warn({ error }, "Dictionary Redis integrity probe failed");
      return false;
    }
  }

  private async persistRedisIndex(
    redis: RedisConnection,
    payload: {
      candidates: DictionaryCandidate[];
      indexes: DictionaryIndexes;
      totalRows: number;
      processedRows: number;
      insertedRows: number;
      skippedDuplicateRows: number;
      hskMappedRows: number;
      startedAt: number;
    },
  ): Promise<void> {
    const nowIso = new Date().toISOString();

    await redis.hSet(REDIS_META_HASH, {
      status: "building",
      version: REDIS_INDEX_VERSION,
      updatedAt: nowIso,
      totalRows: String(payload.totalRows),
      totalIndexedEntries: "0",
    });

    await redis.del([REDIS_ENTRIES_HASH, ...Object.values(REDIS_INDEX_HASHES)]);

    await this.writeCandidatesToRedis(redis, payload.candidates);

    for (const [indexName, index] of Object.entries(payload.indexes) as Array<
      [RedisIndexName, Map<string, string[]>]
    >) {
      await this.writeIndexToRedis(redis, REDIS_INDEX_HASHES[indexName], index);
    }

    await redis.hSet(REDIS_META_HASH, {
      status: "ready",
      version: REDIS_INDEX_VERSION,
      updatedAt: nowIso,
      totalRows: String(payload.totalRows),
      processedRows: String(payload.processedRows),
      insertedRows: String(payload.insertedRows),
      skippedDuplicateRows: String(payload.skippedDuplicateRows),
      hskMappedRows: String(payload.hskMappedRows),
      totalIndexedEntries: String(payload.candidates.length),
      durationMs: String(Date.now() - payload.startedAt),
    });
  }

  private async writeCandidatesToRedis(
    redis: RedisConnection,
    candidates: DictionaryCandidate[],
  ): Promise<void> {
    let chunk: Record<string, string> = {};
    let chunkSize = 0;

    for (const candidate of candidates) {
      chunk[candidate._id] = JSON.stringify(candidate);
      chunkSize += 1;

      if (chunkSize >= REDIS_HASH_WRITE_BATCH_SIZE) {
        await redis.hSet(REDIS_ENTRIES_HASH, chunk);
        chunk = {};
        chunkSize = 0;
      }
    }

    if (chunkSize > 0) {
      await redis.hSet(REDIS_ENTRIES_HASH, chunk);
    }
  }

  private async writeIndexToRedis(
    redis: RedisConnection,
    hashKey: string,
    index: Map<string, string[]>,
  ): Promise<void> {
    let chunk: Record<string, string> = {};
    let chunkSize = 0;

    for (const [token, candidateIds] of index.entries()) {
      chunk[token] = JSON.stringify(candidateIds);
      chunkSize += 1;

      if (chunkSize >= REDIS_HASH_WRITE_BATCH_SIZE) {
        await redis.hSet(hashKey, chunk);
        chunk = {};
        chunkSize = 0;
      }
    }

    if (chunkSize > 0) {
      await redis.hSet(hashKey, chunk);
    }
  }

  private parseRedisIndexPayload(payload: string): string[] {
    try {
      const parsed = JSON.parse(payload);

      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .map((candidateId) => String(candidateId).trim())
        .filter((candidateId) => candidateId.length > 0);
    } catch {
      return [];
    }
  }

  private buildChineseLookupTokens(query: string): string[] {
    const normalized = query.trim();

    if (!normalized) {
      return [];
    }

    const chars = Array.from(normalized);
    const maxWindow = Math.min(4, chars.length);
    const tokenSet = new Set<string>([normalized]);

    for (let size = 1; size <= maxWindow; size += 1) {
      for (let start = 0; start <= chars.length - size; start += 1) {
        tokenSet.add(chars.slice(start, start + size).join(""));
      }
    }

    return Array.from(tokenSet);
  }

  private buildEnglishFallbackTokens(words: string[]): string[] {
    if (words.length === 0) {
      return [];
    }

    const tokenSet = new Set<string>();

    for (const word of words.slice(0, 3)) {
      if (!word) {
        continue;
      }

      const maxLength = Math.min(PREFIX_INDEX_MAX_LENGTH, word.length - 1);
      for (let size = 2; size <= maxLength; size += 1) {
        tokenSet.add(word.slice(0, size));
      }
    }

    return Array.from(tokenSet);
  }

  private parseInt(value: string | undefined): number {
    if (!value) {
      return 0;
    }

    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private buildCacheKey(params: {
    query: string;
    limit: number;
    hskLevel?: number;
  }): string {
    const queryPart = encodeURIComponent(params.query);
    const hskPart = params.hskLevel ?? "all";
    return `dictionary:search:${REDIS_INDEX_VERSION}:${params.limit}:${hskPart}:${queryPart}`;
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

    if (
      normalizedQuery.inputType === "english" &&
      normalizedQuery.englishNormalized
    ) {
      this.collectFromIndex(
        this.indexes.englishExact,
        [normalizedQuery.englishNormalized],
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
    const { candidateMap, hskLevel, normalizedQuery, limit } = params;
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

    if (
      normalizedQuery.isLikelyPinyin &&
      normalizedQuery.pinyinCompact.length >= 2
    ) {
      this.collectFromExactPrefix(normalizedQuery.pinyinCompact, collector);
    }

    if (
      normalizedQuery.inputType === "english" &&
      normalizedQuery.englishWords.length > 0
    ) {
      const lookupWords = this.buildEnglishLookupWords(
        normalizedQuery.englishWords,
      );

      if (lookupWords.length === 0) {
        return;
      }

      this.collectFromIndex(
        this.indexes.englishWordBoundary,
        lookupWords,
        collector,
      );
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
      normalizedQuery.inputType === "english" &&
      normalizedQuery.englishWords.length > 0
    ) {
      const fallbackTokens = this.buildEnglishFallbackTokens(
        this.buildEnglishLookupWords(normalizedQuery.englishWords),
      );

      if (fallbackTokens.length === 0) {
        return;
      }

      this.collectFromIndex(
        this.indexes.englishRelatedPrefix,
        fallbackTokens,
        collector,
      );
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
      englishExact: new Map<string, string[]>(),
      englishWordBoundary: new Map<string, string[]>(),
      englishRelatedPrefix: new Map<string, string[]>(),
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

    this.addEnglishIndexes(indexes, candidate);
  }

  private addEnglishIndexes(
    indexes: DictionaryIndexes,
    candidate: DictionaryCandidate,
  ): void {
    const seenWords = new Set<string>();

    for (const definition of candidate.englishNormalized) {
      const normalizedDefinition = definition.trim();

      if (!normalizedDefinition) {
        continue;
      }

      this.addIndexValue(
        indexes.englishExact,
        normalizedDefinition,
        candidate._id,
      );

      const words = this.extractEnglishWords(normalizedDefinition);

      for (const word of words) {
        if (!seenWords.has(word)) {
          this.addIndexValue(indexes.englishWordBoundary, word, candidate._id);
          seenWords.add(word);
        }

        const maxLength = Math.min(PREFIX_INDEX_MAX_LENGTH, word.length - 1);

        for (let size = 2; size <= maxLength; size += 1) {
          this.addIndexValue(
            indexes.englishRelatedPrefix,
            word.slice(0, size),
            candidate._id,
          );
        }
      }
    }
  }

  private extractEnglishWords(value: string): string[] {
    const matches = value.match(ENGLISH_WORD_PATTERN);

    if (!matches) {
      return [];
    }

    return Array.from(
      new Set(
        matches.map((word) => word.trim()).filter((word) => word.length > 1),
      ),
    );
  }

  private buildEnglishLookupWords(words: string[]): string[] {
    const uniqueWords = Array.from(
      new Set(
        words.map((word) => word.trim()).filter((word) => word.length > 1),
      ),
    );

    if (uniqueWords.length === 0) {
      return [];
    }

    const nonStopWords = uniqueWords.filter(
      (word) => !ENGLISH_STOP_WORDS.has(word),
    );
    const prioritizedWords =
      nonStopWords.length > 0 ? nonStopWords : uniqueWords;

    return prioritizedWords.sort((left, right) => right.length - left.length);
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
