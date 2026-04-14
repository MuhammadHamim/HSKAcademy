import type {
  DictionaryMatchType,
  IDictionaryPreloadEntry,
  IDictionarySearchItem,
  IDictionarySearchParams,
  IDictionarySearchResponse,
} from "@repo/types";
import {
  collection,
  documentId,
  getDocs,
  getDocsFromCache,
  limit,
  orderBy,
  query,
  startAfter,
  type DocumentData,
  type Query,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";
const DICTIONARY_COLLECTION_CANDIDATES = [
  "dictionaryEntries",
  "dictionaryentries",
] as const;

const DICTIONARY_OFFLINE_CACHE_PREFIX = "hsk:dictionary:search:";
const DICTIONARY_OFFLINE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DICTIONARY_CHINESE_CHAR_PATTERN = /[\u3400-\u9fff]/;
const DICTIONARY_OFFLINE_CACHE_DB_NAME = "hsk-dictionary-cache";
const DICTIONARY_OFFLINE_CACHE_DB_VERSION = 1;
const DICTIONARY_OFFLINE_CACHE_STORE_NAME = "search-cache";
const DICTIONARY_SESSION_CACHE_PREFIX = "hsk:dictionary:session:v2:";
const DICTIONARY_SESSION_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const DICTIONARY_DATASET_PRELOAD_LIMIT = 1000;
const DICTIONARY_DATASET_PRELOAD_MAX_LIMIT = 2000;

type DictionarySessionSearchEntry = IDictionaryPreloadEntry & {
  simplifiedLower: string;
  traditionalLower: string;
  pinyinNumberedLower: string;
  pinyinToneAgnosticLower: string;
  pinyinToneAgnosticCompact: string;
  pinyinInitials: string;
  englishDefinitionsLower: string[];
};

type DictionarySessionDatasetState = {
  status: "idle" | "loading" | "ready" | "failed";
  entries: DictionarySessionSearchEntry[];
  totalIndexedEntries: number;
  loadedAt: number;
  hskOnly: boolean;
};

type DictionaryOfflineCacheRecord = {
  savedAt: number;
  buildId: string;
  payload: IDictionarySearchResponse;
};

type DictionarySessionCacheRecord = DictionaryOfflineCacheRecord;

type DictionaryIndexedDbCacheRecord = DictionaryOfflineCacheRecord & {
  key: string;
};

type ImportMetaDictionaryEnv = {
  APP_BUILD_ID?: string;
  APP_VERCEL_GIT_COMMIT_SHA?: string;
  APP_GIT_COMMIT_SHA?: string;
  VITE_APP_BUILD_ID?: string;
  VITE_VERCEL_GIT_COMMIT_SHA?: string;
  VITE_GIT_COMMIT_SHA?: string;
};

type DictionaryNormalizeSearchParams = Required<
  Pick<IDictionarySearchParams, "query">
> & {
  limit: number;
  hskLevel?: number;
};

type DictionaryDatasetPreloadState = {
  entries: DictionarySessionSearchEntry[];
  totalIndexedEntries: number;
  hskOnly: boolean;
};

type FirestorePreloadChunkResult = {
  items: IDictionaryPreloadEntry[];
  nextCursor: QueryDocumentSnapshot<DocumentData> | null;
  totalIndexedEntries: number;
};

export type DictionaryDatasetPreloadParams = {
  limit?: number;
  hskOnly?: boolean;
};

const DICTIONARY_CACHE_BUILD_ID = resolveDictionaryCacheBuildId();

let dictionaryOfflineCacheDbPromise: Promise<IDBDatabase | null> | null = null;
let dictionaryDatasetPreloadPromise: Promise<void> | null = null;
let dictionaryCollectionNamePromise: Promise<string> | null = null;

let dictionarySessionDataset: DictionarySessionDatasetState = {
  status: "idle",
  entries: [],
  totalIndexedEntries: 0,
  loadedAt: 0,
  hskOnly: true,
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function resolveDictionaryCacheBuildId(): string {
  const env = (
    import.meta as ImportMeta & {
      env?: ImportMetaDictionaryEnv;
    }
  ).env;

  const buildId =
    env?.APP_BUILD_ID ??
    env?.APP_VERCEL_GIT_COMMIT_SHA ??
    env?.APP_GIT_COMMIT_SHA ??
    env?.VITE_APP_BUILD_ID ??
    env?.VITE_VERCEL_GIT_COMMIT_SHA ??
    env?.VITE_GIT_COMMIT_SHA;

  if (typeof buildId === "string" && buildId.trim().length > 0) {
    return buildId.trim();
  }

  return "default";
}

function normalizeOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.trim());
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return undefined;
}

function normalizeHskLevel(value: unknown): number | null {
  const parsed = normalizeOptionalNumber(value);
  if (parsed == null) {
    return null;
  }

  const integer = Math.trunc(parsed);
  if (integer < 1 || integer > 9) {
    return null;
  }

  return integer;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}

function splitEnglishDefinitionsFromString(value: string): string[] {
  const normalized = value.trim();
  if (!normalized) {
    return [];
  }

  return uniqueStrings(
    normalized
      .split(/[;|/\n\r]+/)
      .map((token) => token.trim())
      .filter(Boolean),
  );
}

function normalizeEnglishDefinitions(value: unknown): string[] {
  if (Array.isArray(value)) {
    const flattened: string[] = [];

    for (const item of value) {
      if (typeof item === "string") {
        flattened.push(...splitEnglishDefinitionsFromString(item));
      }
    }

    return uniqueStrings(flattened);
  }

  if (typeof value === "string") {
    return splitEnglishDefinitionsFromString(value);
  }

  return [];
}

function normalizePinyinToneAgnostic(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[1-5]/g, "")
    .replace(/ü/g, "u")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function compactLatinNumeric(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function extractPinyinInitials(input: string): string {
  const syllables = input.split(/[^a-z0-9]+/).filter(Boolean);
  return syllables.map((syllable) => syllable[0] ?? "").join("");
}

function hasChineseCharacters(input: string): boolean {
  return /[\u3400-\u9fff]/.test(input);
}

function normalizeDictionaryPreloadEntry(input: {
  id: unknown;
  value: Record<string, unknown>;
}): IDictionaryPreloadEntry | null {
  const row = input.value;

  const id = normalizeString(input.id) || normalizeString(row._id);
  const simplified = normalizeString(
    row.simplified ?? row.simp ?? row.hanziSimplified ?? row.word,
  );
  const traditional = normalizeString(
    row.traditional ??
      row.trad ??
      row.hanziTraditional ??
      row.wordTraditional ??
      simplified,
  );

  const pinyinNumberedRaw = normalizeString(
    row.pinyinNumbered ??
      row.pinyin ??
      row.pronunciation ??
      row.pinyin_numbered,
  );
  const pinyinToneAgnosticRaw = normalizeString(
    row.pinyinToneAgnostic ??
      row.pinyin_tone_agnostic ??
      row.pinyinTone ??
      row.pinyinBase,
  );

  const pinyinNumbered = pinyinNumberedRaw || pinyinToneAgnosticRaw;
  const pinyinToneAgnostic =
    pinyinToneAgnosticRaw || normalizePinyinToneAgnostic(pinyinNumbered);

  const englishDefinitions = normalizeEnglishDefinitions(
    row.englishDefinitions ??
      row.definitions ??
      row.definition ??
      row.english ??
      row.gloss,
  );

  if (!id || !simplified || !traditional || !pinyinNumbered) {
    return null;
  }

  if (englishDefinitions.length === 0) {
    return null;
  }

  const hskLevel = normalizeHskLevel(row.hskLevel ?? row.hsk ?? row.level);

  return {
    id,
    simplified,
    traditional,
    pinyinNumbered,
    pinyinToneAgnostic,
    englishDefinitions,
    hskLevel,
  };
}

function toDictionarySessionSearchEntry(
  entry: IDictionaryPreloadEntry,
): DictionarySessionSearchEntry {
  const pinyinToneAgnosticLower = normalizePinyinToneAgnostic(
    entry.pinyinToneAgnostic,
  );

  return {
    ...entry,
    simplifiedLower: entry.simplified.toLowerCase(),
    traditionalLower: entry.traditional.toLowerCase(),
    pinyinNumberedLower: entry.pinyinNumbered.toLowerCase(),
    pinyinToneAgnosticLower,
    pinyinToneAgnosticCompact: compactLatinNumeric(pinyinToneAgnosticLower),
    pinyinInitials: extractPinyinInitials(pinyinToneAgnosticLower),
    englishDefinitionsLower: entry.englishDefinitions.map((definition) =>
      definition.toLowerCase(),
    ),
  };
}

function scorePreloadedDictionaryEntry(input: {
  entry: DictionarySessionSearchEntry;
  normalizedQuery: string;
  compactLatinQuery: string;
  containsChinese: boolean;
}): { score: number; matchType: DictionaryMatchType } | null {
  const { entry, normalizedQuery, compactLatinQuery, containsChinese } = input;

  let bestScore = 0;
  let bestMatchType: DictionaryMatchType = "fuzzy";

  const updateBest = (score: number, matchType: DictionaryMatchType) => {
    if (score > bestScore) {
      bestScore = score;
      bestMatchType = matchType;
    }
  };

  if (containsChinese) {
    if (
      entry.simplified === normalizedQuery ||
      entry.traditional === normalizedQuery
    ) {
      updateBest(260, "exact-hanzi");
    } else if (
      entry.simplified.startsWith(normalizedQuery) ||
      entry.traditional.startsWith(normalizedQuery)
    ) {
      updateBest(230, "exact-hanzi");
    } else if (
      entry.simplifiedLower.includes(normalizedQuery) ||
      entry.traditionalLower.includes(normalizedQuery)
    ) {
      updateBest(180, "fuzzy");
    }
  }

  if (entry.pinyinNumberedLower === normalizedQuery) {
    updateBest(220, "exact-pinyin");
  }

  if (
    entry.pinyinToneAgnosticLower === normalizedQuery ||
    (compactLatinQuery.length > 0 &&
      entry.pinyinToneAgnosticCompact === compactLatinQuery)
  ) {
    updateBest(210, "tone-agnostic");
  }

  if (compactLatinQuery.length >= 2) {
    if (entry.pinyinToneAgnosticCompact.startsWith(compactLatinQuery)) {
      updateBest(185, "partial-pinyin");
    } else if (entry.pinyinToneAgnosticCompact.includes(compactLatinQuery)) {
      updateBest(155, "partial-pinyin");
    }

    if (entry.pinyinInitials.startsWith(compactLatinQuery)) {
      updateBest(175, "pinyin-initials");
    }
  }

  for (const definition of entry.englishDefinitionsLower) {
    if (definition === normalizedQuery) {
      updateBest(205, "english-exact");
      continue;
    }

    if (definition.startsWith(normalizedQuery)) {
      updateBest(170, "english-prefix");
      continue;
    }

    if (definition.includes(normalizedQuery)) {
      updateBest(140, "fuzzy");
    }
  }

  if (bestScore <= 0) {
    return null;
  }

  return {
    score: bestScore,
    matchType: bestMatchType,
  };
}

function searchPreloadedDictionaryDataset(
  params: DictionaryNormalizeSearchParams,
): IDictionarySearchResponse | null {
  if (
    (dictionarySessionDataset.status !== "ready" &&
      dictionarySessionDataset.status !== "loading") ||
    dictionarySessionDataset.entries.length === 0
  ) {
    return null;
  }

  const queryText = params.query.trim();
  if (!queryText) {
    return null;
  }

  const startedAt = Date.now();
  const normalizedQuery = queryText.toLowerCase();
  const compactLatinQuery = compactLatinNumeric(
    normalizePinyinToneAgnostic(normalizedQuery),
  );
  const containsChinese = hasChineseCharacters(queryText);

  const scoredItems: Array<{
    entry: DictionarySessionSearchEntry;
    score: number;
    matchType: DictionaryMatchType;
  }> = [];

  for (const entry of dictionarySessionDataset.entries) {
    if (
      params.hskLevel != null &&
      (entry.hskLevel == null || entry.hskLevel !== params.hskLevel)
    ) {
      continue;
    }

    const scored = scorePreloadedDictionaryEntry({
      entry,
      normalizedQuery,
      compactLatinQuery,
      containsChinese,
    });

    if (!scored) {
      continue;
    }

    scoredItems.push({
      entry,
      score: scored.score,
      matchType: scored.matchType,
    });
  }

  if (scoredItems.length === 0) {
    return null;
  }

  scoredItems.sort((left, right) => {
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

  const items: IDictionarySearchItem[] = scoredItems
    .slice(0, params.limit)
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

  return {
    query: queryText,
    limit: params.limit,
    hskLevel: params.hskLevel,
    source: "memory-cache",
    durationMs: Date.now() - startedAt,
    totalCandidates: scoredItems.length,
    totalIndexedEntries:
      dictionarySessionDataset.totalIndexedEntries ||
      dictionarySessionDataset.entries.length,
    items,
  };
}

function normalizeDictionarySearchParams(
  params: IDictionarySearchParams,
): DictionaryNormalizeSearchParams {
  return {
    query: params.query.trim(),
    limit: params.limit ?? 12,
    hskLevel: params.hskLevel,
  };
}

function hasUsableOfflineDictionaryPayload(
  payload: IDictionarySearchResponse,
): boolean {
  return payload.items.length > 0 || payload.totalIndexedEntries > 0;
}

function createEmptySearchResponse(input: {
  query: string;
  limit: number;
  hskLevel?: number;
  source: IDictionarySearchResponse["source"];
  totalIndexedEntries?: number;
}): IDictionarySearchResponse {
  return {
    query: input.query,
    limit: input.limit,
    ...(input.hskLevel != null
      ? {
          hskLevel: input.hskLevel,
        }
      : {}),
    source: input.source,
    durationMs: 0,
    totalCandidates: 0,
    totalIndexedEntries: input.totalIndexedEntries ?? 0,
    items: [],
  };
}

function buildDictionaryOfflineCacheKey(
  params: DictionaryNormalizeSearchParams,
): string {
  const normalizedQuery = params.query.trim().toLowerCase();
  return `${DICTIONARY_OFFLINE_CACHE_PREFIX}${normalizedQuery}:${params.limit}:${params.hskLevel ?? "all"}`;
}

function buildDictionarySessionCacheKey(offlineCacheKey: string): string {
  return `${DICTIONARY_SESSION_CACHE_PREFIX}${offlineCacheKey}`;
}

function normalizeOfflinePayloadSource(
  payload: IDictionarySearchResponse,
): IDictionarySearchResponse {
  return {
    ...payload,
    source: "offline-cache",
  };
}

function normalizeSessionPayloadSource(
  payload: IDictionarySearchResponse,
): IDictionarySearchResponse {
  return {
    ...payload,
    source: "memory-cache",
    durationMs: 0,
  };
}

function createDictionaryOfflineCacheDb(): Promise<IDBDatabase | null> {
  if (
    typeof window === "undefined" ||
    typeof window.indexedDB === "undefined"
  ) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(
        DICTIONARY_OFFLINE_CACHE_DB_NAME,
        DICTIONARY_OFFLINE_CACHE_DB_VERSION,
      );

      request.onerror = () => {
        resolve(null);
      };

      request.onupgradeneeded = () => {
        const db = request.result;
        if (
          !db.objectStoreNames.contains(DICTIONARY_OFFLINE_CACHE_STORE_NAME)
        ) {
          db.createObjectStore(DICTIONARY_OFFLINE_CACHE_STORE_NAME, {
            keyPath: "key",
          });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dictionaryOfflineCacheDbPromise = null;
        };
        resolve(db);
      };
    } catch {
      resolve(null);
    }
  });
}

async function openDictionaryOfflineCacheDb(): Promise<IDBDatabase | null> {
  if (!dictionaryOfflineCacheDbPromise) {
    dictionaryOfflineCacheDbPromise = createDictionaryOfflineCacheDb();
  }

  return dictionaryOfflineCacheDbPromise;
}

function writeDictionaryOfflineCacheToLocalStorage(
  key: string,
  payload: IDictionarySearchResponse,
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    const record: DictionaryOfflineCacheRecord = {
      savedAt: Date.now(),
      payload,
      buildId: DICTIONARY_CACHE_BUILD_ID,
    };
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Ignore quota and storage permission failures.
  }
}

function writeDictionarySessionCache(
  key: string,
  payload: IDictionarySearchResponse,
): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    const record: DictionarySessionCacheRecord = {
      savedAt: Date.now(),
      payload,
      buildId: DICTIONARY_CACHE_BUILD_ID,
    };
    window.sessionStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Ignore storage permission failures.
  }
}

function readDictionarySessionCache(
  key: string,
): IDictionarySearchResponse | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) {
      return null;
    }

    const record = JSON.parse(raw) as Partial<DictionarySessionCacheRecord>;
    if (
      !record ||
      typeof record.savedAt !== "number" ||
      !record.payload ||
      record.buildId !== DICTIONARY_CACHE_BUILD_ID
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }

    if (Date.now() - record.savedAt > DICTIONARY_SESSION_CACHE_TTL_MS) {
      window.sessionStorage.removeItem(key);
      return null;
    }

    return normalizeSessionPayloadSource(record.payload);
  } catch {
    return null;
  }
}

function readDictionaryOfflineCacheFromLocalStorage(
  key: string,
): IDictionarySearchResponse | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return null;
    }

    const record = JSON.parse(raw) as Partial<DictionaryOfflineCacheRecord>;
    if (
      !record ||
      typeof record.savedAt !== "number" ||
      !record.payload ||
      record.buildId !== DICTIONARY_CACHE_BUILD_ID
    ) {
      window.localStorage.removeItem(key);
      return null;
    }

    if (Date.now() - record.savedAt > DICTIONARY_OFFLINE_CACHE_TTL_MS) {
      window.localStorage.removeItem(key);
      return null;
    }

    return normalizeOfflinePayloadSource(record.payload);
  } catch {
    return null;
  }
}

async function writeDictionaryOfflineCacheToIndexedDb(
  key: string,
  payload: IDictionarySearchResponse,
): Promise<boolean> {
  const db = await openDictionaryOfflineCacheDb();
  if (!db) {
    return false;
  }

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(
        DICTIONARY_OFFLINE_CACHE_STORE_NAME,
        "readwrite",
      );
      const store = transaction.objectStore(
        DICTIONARY_OFFLINE_CACHE_STORE_NAME,
      );
      const record: DictionaryIndexedDbCacheRecord = {
        key,
        savedAt: Date.now(),
        buildId: DICTIONARY_CACHE_BUILD_ID,
        payload,
      };

      transaction.oncomplete = () => {
        resolve(true);
      };
      transaction.onerror = () => {
        resolve(false);
      };
      transaction.onabort = () => {
        resolve(false);
      };

      store.put(record);
    } catch {
      resolve(false);
    }
  });
}

async function readDictionaryOfflineCacheFromIndexedDb(
  key: string,
): Promise<IDictionarySearchResponse | null> {
  const db = await openDictionaryOfflineCacheDb();
  if (!db) {
    return null;
  }

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(
        DICTIONARY_OFFLINE_CACHE_STORE_NAME,
        "readonly",
      );
      const store = transaction.objectStore(
        DICTIONARY_OFFLINE_CACHE_STORE_NAME,
      );
      const request = store.get(key);

      request.onerror = () => {
        resolve(null);
      };

      request.onsuccess = () => {
        const record = request.result as
          | DictionaryIndexedDbCacheRecord
          | undefined;
        if (!record || typeof record.savedAt !== "number" || !record.payload) {
          resolve(null);
          return;
        }

        if (
          record.buildId !== DICTIONARY_CACHE_BUILD_ID ||
          Date.now() - record.savedAt > DICTIONARY_OFFLINE_CACHE_TTL_MS
        ) {
          void deleteDictionaryOfflineCacheFromIndexedDb(key);
          resolve(null);
          return;
        }

        resolve(normalizeOfflinePayloadSource(record.payload));
      };
    } catch {
      resolve(null);
    }
  });
}

async function deleteDictionaryOfflineCacheFromIndexedDb(
  key: string,
): Promise<void> {
  const db = await openDictionaryOfflineCacheDb();
  if (!db) {
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const transaction = db.transaction(
        DICTIONARY_OFFLINE_CACHE_STORE_NAME,
        "readwrite",
      );
      const store = transaction.objectStore(
        DICTIONARY_OFFLINE_CACHE_STORE_NAME,
      );
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onerror = () => {
        resolve();
      };
      transaction.onabort = () => {
        resolve();
      };
      store.delete(key);
    } catch {
      resolve();
    }
  });
}

async function writeDictionaryOfflineCache(
  key: string,
  payload: IDictionarySearchResponse,
): Promise<void> {
  const persisted = await writeDictionaryOfflineCacheToIndexedDb(key, payload);

  if (!persisted) {
    writeDictionaryOfflineCacheToLocalStorage(key, payload);
    return;
  }

  writeDictionaryOfflineCacheToLocalStorage(key, payload);
}

async function readDictionaryOfflineCache(
  key: string,
): Promise<IDictionarySearchResponse | null> {
  const indexedDbCachedPayload =
    await readDictionaryOfflineCacheFromIndexedDb(key);
  if (indexedDbCachedPayload) {
    return indexedDbCachedPayload;
  }

  return readDictionaryOfflineCacheFromLocalStorage(key);
}

function normalizeDictionaryDatasetPreloadParams(
  params?: DictionaryDatasetPreloadParams,
): {
  limit: number;
  hskOnly: boolean;
} {
  const rawLimit = params?.limit ?? DICTIONARY_DATASET_PRELOAD_LIMIT;
  const normalizedLimit = Number.isFinite(rawLimit)
    ? Math.trunc(rawLimit)
    : DICTIONARY_DATASET_PRELOAD_LIMIT;

  const limitValue = Math.min(
    Math.max(normalizedLimit, 50),
    DICTIONARY_DATASET_PRELOAD_MAX_LIMIT,
  );

  return {
    limit: limitValue,
    hskOnly: params?.hskOnly ?? false,
  };
}

function doesDictionaryDatasetSatisfyRequest(
  state: DictionarySessionDatasetState,
  requestedHskOnly: boolean,
): boolean {
  if (state.status !== "ready" || state.entries.length === 0) {
    return false;
  }

  if (!requestedHskOnly) {
    return !state.hskOnly;
  }

  return true;
}

async function getDocsCacheFirst(
  targetQuery: Query<DocumentData>,
): Promise<QuerySnapshot<DocumentData>> {
  try {
    const cachedSnapshot = await getDocsFromCache(targetQuery);
    if (cachedSnapshot.docs.length > 0) {
      // Keep IndexedDB cache fresh without blocking first paint.
      void getDocs(targetQuery).catch(() => {
        // Ignore refresh failures; query result already served from cache.
      });

      return cachedSnapshot;
    }
  } catch {
    // Cache may be unavailable on first load or storage-restricted browsers.
  }

  return getDocs(targetQuery);
}

async function resolveDictionaryCollectionName(): Promise<string> {
  if (!dictionaryCollectionNamePromise) {
    dictionaryCollectionNamePromise = (async () => {
      for (const collectionName of DICTIONARY_COLLECTION_CANDIDATES) {
        try {
          const snapshot = await getDocsCacheFirst(
            query(collection(firestoreDb, collectionName), limit(1)),
          );

          if (snapshot.docs.length > 0) {
            return collectionName;
          }
        } catch {
          // Continue probing candidate collection names.
        }
      }

      return DICTIONARY_COLLECTION_CANDIDATES[0];
    })();
  }

  return dictionaryCollectionNamePromise;
}

async function fetchDictionaryPreloadChunkFromFirestore(params: {
  cursor: QueryDocumentSnapshot<DocumentData> | null;
  limit: number;
  hskOnly: boolean;
}): Promise<FirestorePreloadChunkResult> {
  const collectionName = await resolveDictionaryCollectionName();

  const constraints: QueryConstraint[] = [];
  constraints.push(orderBy(documentId(), "asc"));

  if (params.cursor) {
    constraints.push(startAfter(params.cursor));
  }

  constraints.push(limit(params.limit));

  const snapshot = await getDocsCacheFirst(
    query(collection(firestoreDb, collectionName), ...constraints),
  );

  const items: IDictionaryPreloadEntry[] = [];
  for (const snapshotItem of snapshot.docs) {
    const entry = normalizeDictionaryPreloadEntry({
      id: snapshotItem.id,
      value: snapshotItem.data() as Record<string, unknown>,
    });

    if (!entry) {
      continue;
    }

    if (params.hskOnly && entry.hskLevel == null) {
      continue;
    }

    items.push(entry);
  }

  return {
    items,
    nextCursor: snapshot.docs[snapshot.docs.length - 1] ?? null,
    totalIndexedEntries: 0,
  };
}

async function yieldToMainThread(): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

async function loadDictionaryDatasetFromFirestore(options: {
  limit: number;
  hskOnly: boolean;
}): Promise<DictionaryDatasetPreloadState> {
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let guard = 0;

  const entries: DictionarySessionSearchEntry[] = [];
  let totalIndexedEntries = 0;

  while (guard < 10_000) {
    guard += 1;

    const chunk = await fetchDictionaryPreloadChunkFromFirestore({
      cursor,
      limit: options.limit,
      hskOnly: options.hskOnly,
    });

    totalIndexedEntries = Math.max(
      totalIndexedEntries,
      chunk.totalIndexedEntries,
    );

    for (const item of chunk.items) {
      entries.push(toDictionarySessionSearchEntry(item));
    }

    if (!chunk.nextCursor) {
      break;
    }

    if (cursor?.id === chunk.nextCursor.id) {
      break;
    }

    cursor = chunk.nextCursor;
    await yieldToMainThread();
  }

  return {
    entries,
    totalIndexedEntries: Math.max(totalIndexedEntries, entries.length),
    hskOnly: options.hskOnly,
  };
}

export async function preloadDictionaryDataset(
  params?: DictionaryDatasetPreloadParams,
): Promise<void> {
  const normalized = normalizeDictionaryDatasetPreloadParams(params);

  if (
    doesDictionaryDatasetSatisfyRequest(
      dictionarySessionDataset,
      normalized.hskOnly,
    )
  ) {
    return;
  }

  if (dictionaryDatasetPreloadPromise) {
    await dictionaryDatasetPreloadPromise;

    if (
      doesDictionaryDatasetSatisfyRequest(
        dictionarySessionDataset,
        normalized.hskOnly,
      )
    ) {
      return;
    }
  }

  const previousState = dictionarySessionDataset;
  const preservePreviousReadyDatasetDuringUpgrade =
    !normalized.hskOnly &&
    previousState.status === "ready" &&
    previousState.entries.length > 0 &&
    previousState.hskOnly;

  const loadingState: DictionarySessionDatasetState = {
    status: "loading",
    entries: [],
    totalIndexedEntries: 0,
    loadedAt: 0,
    hskOnly: normalized.hskOnly,
  };

  if (!preservePreviousReadyDatasetDuringUpgrade) {
    dictionarySessionDataset = loadingState;
  }

  const preloadPromise = (async () => {
    let dataset: DictionaryDatasetPreloadState | null = null;

    try {
      dataset = await loadDictionaryDatasetFromFirestore(normalized);
    } catch {
      dataset = null;
    }

    if (!dataset || dataset.entries.length === 0) {
      throw new Error("Dictionary dataset preload failed.");
    }

    dictionarySessionDataset = {
      status: "ready",
      entries: dataset.entries,
      totalIndexedEntries: Math.max(
        dataset.totalIndexedEntries,
        dataset.entries.length,
      ),
      loadedAt: Date.now(),
      hskOnly: dataset.hskOnly,
    };
  })()
    .catch(() => {
      if (preservePreviousReadyDatasetDuringUpgrade) {
        dictionarySessionDataset = previousState;
        return;
      }

      if (previousState.status === "ready") {
        dictionarySessionDataset = previousState;
        return;
      }

      dictionarySessionDataset = {
        status: "failed",
        entries: [],
        totalIndexedEntries: 0,
        loadedAt: 0,
        hskOnly: normalized.hskOnly,
      };
    })
    .finally(() => {
      dictionaryDatasetPreloadPromise = null;
    });

  dictionaryDatasetPreloadPromise = preloadPromise;
  await preloadPromise;
}

export function hasSufficientDictionarySearchInput(query: string): boolean {
  const trimmed = query.trim();

  if (trimmed.length === 0) {
    return false;
  }

  if (DICTIONARY_CHINESE_CHAR_PATTERN.test(trimmed)) {
    return true;
  }

  return trimmed.replace(/\s+/g, "").length >= 2;
}

export function getDictionarySearchPlaceholder(
  params: IDictionarySearchParams,
): IDictionarySearchResponse | null {
  const normalized = normalizeDictionarySearchParams(params);
  if (!hasSufficientDictionarySearchInput(normalized.query)) {
    return null;
  }

  return searchPreloadedDictionaryDataset(normalized);
}

export async function fetchDictionarySearch(
  params: IDictionarySearchParams,
  signal?: AbortSignal,
): Promise<IDictionarySearchResponse> {
  if (signal?.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }

  const normalized = normalizeDictionarySearchParams(params);

  if (!normalized.query) {
    return createEmptySearchResponse({
      query: "",
      limit: normalized.limit,
      source: "database",
    });
  }

  const cacheKey = buildDictionaryOfflineCacheKey(normalized);
  const sessionCacheKey = buildDictionarySessionCacheKey(cacheKey);

  const sessionPayload = readDictionarySessionCache(sessionCacheKey);
  if (sessionPayload && hasUsableOfflineDictionaryPayload(sessionPayload)) {
    return sessionPayload;
  }

  const preloadedPayload = searchPreloadedDictionaryDataset(normalized);
  if (preloadedPayload && preloadedPayload.items.length > 0) {
    writeDictionarySessionCache(sessionCacheKey, preloadedPayload);
    void writeDictionaryOfflineCache(cacheKey, preloadedPayload);
    return preloadedPayload;
  }

  if (dictionarySessionDataset.status === "idle") {
    try {
      await preloadDictionaryDataset({ hskOnly: true });
    } catch {
      // Continue with offline/session cache if Firestore is temporarily unavailable.
    }
  }

  const postPreloadPayload = searchPreloadedDictionaryDataset(normalized);
  if (postPreloadPayload && postPreloadPayload.items.length > 0) {
    writeDictionarySessionCache(sessionCacheKey, postPreloadPayload);
    void writeDictionaryOfflineCache(cacheKey, postPreloadPayload);
    return postPreloadPayload;
  }

  if (
    dictionarySessionDataset.status === "ready" &&
    dictionarySessionDataset.entries.length > 0 &&
    !dictionarySessionDataset.hskOnly
  ) {
    return createEmptySearchResponse({
      query: normalized.query,
      limit: normalized.limit,
      hskLevel: normalized.hskLevel,
      source: "memory-cache",
      totalIndexedEntries:
        dictionarySessionDataset.totalIndexedEntries ||
        dictionarySessionDataset.entries.length,
    });
  }

  const offlinePayload = await readDictionaryOfflineCache(cacheKey);
  if (offlinePayload && hasUsableOfflineDictionaryPayload(offlinePayload)) {
    writeDictionarySessionCache(sessionCacheKey, offlinePayload);
    return offlinePayload;
  }

  if (dictionarySessionDataset.status === "failed") {
    throw new Error(
      "Dictionary is temporarily unavailable from Firebase. Please retry.",
    );
  }

  return createEmptySearchResponse({
    query: normalized.query,
    limit: normalized.limit,
    hskLevel: normalized.hskLevel,
    source: "memory-cache",
    totalIndexedEntries:
      dictionarySessionDataset.totalIndexedEntries ||
      dictionarySessionDataset.entries.length,
  });
}
