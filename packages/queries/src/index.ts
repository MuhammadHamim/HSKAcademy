import {
  QueryClient,
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  type QueryKey,
} from "@tanstack/react-query";
import type {
  ApiResponse,
  ICourse,
  ILesson,
  IVocabulary,
  IReading,
  IGrammar,
  IExercise,
  IUser,
  IUserProgress,
  IForgotPasswordPayload,
  IForgotPasswordResult,
  IProgressCourseSummary,
  IProgressLessonDetail,
  IImportPayload,
  IImportResult,
  ICreateLearnerPayload,
  IUpdateLearnerPayload,
  ITrackLessonTabProgressPayload,
  ITrackExerciseAttemptPayload,
  ITrackExerciseAttemptBatchPayload,
  IRegisterLearnerPayload,
  IResetPasswordPayload,
  IMarkLessonCompletePayload,
  ICreateLearnerFeedbackPayload,
  ILearnerFeedback,
  IUpdateFeedbackStatusPayload,
  LessonAudioGenerationJob,
  LessonAudioGenerationResult,
  ImportContentType,
  ExerciseAutoFillResponse,
  DictionaryMatchType,
  IDictionaryPreloadChunkResponse,
  IDictionaryPreloadEntry,
  LessonCharacter,
  IDictionarySearchItem,
  IDictionarySearchParams,
  IDictionarySearchResponse,
  ThemePreference,
  AdminActivitySession,
  AdminActivitySummary,
  LearnerActivityContext,
} from "@repo/types";
import { createApiClient } from "@repo/utils";

declare global {
  interface Window {
    __HSK_API_URL__?: string;
  }
}

const LOCAL_DEV_API_BASE_URL = "http://localhost:5000/api/v1";

function normalizeApiBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error(
      "API base URL cannot be empty. Please provide a valid APP_API_URL (or legacy VITE_API_URL) environment variable.",
    );
  }

  if (/\/api\/v\d+$/i.test(trimmed)) {
    return trimmed;
  }

  return `${trimmed}/api/v1`;
}

function resolveApiUrlFromEnv(): string | undefined {
  const appEnv = (
    import.meta as ImportMeta & {
      env?: { APP_API_URL?: string; VITE_API_URL?: string };
    }
  ).env;

  return appEnv?.APP_API_URL ?? appEnv?.VITE_API_URL;
}

function isLocalDevelopmentRuntime(): boolean {
  const viteEnv = (
    import.meta as ImportMeta & {
      env?: { DEV?: boolean };
    }
  ).env;

  if (viteEnv?.DEV) {
    return true;
  }

  if (typeof window === "undefined") {
    return false;
  }

  return (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
  );
}

export function resolveApiBaseUrl(): string {
  if (typeof window !== "undefined" && window.__HSK_API_URL__) {
    return normalizeApiBaseUrl(window.__HSK_API_URL__);
  }

  const apiUrl = resolveApiUrlFromEnv();
  if (apiUrl) {
    return normalizeApiBaseUrl(apiUrl);
  }

  if (isLocalDevelopmentRuntime()) {
    return normalizeApiBaseUrl(LOCAL_DEV_API_BASE_URL);
  }

  throw new Error(
    "API base URL is not configured. Please ensure APP_API_URL (or legacy VITE_API_URL) environment variable is set.",
  );
}

export const apiClient = createApiClient(resolveApiBaseUrl());

function normalizeAccessToken(token?: string): string | undefined {
  if (!token) return undefined;

  const trimmed = token.trim();
  return trimmed || undefined;
}

const authHeaders = (token?: string) => {
  const normalizedToken = normalizeAccessToken(token);

  return normalizedToken
    ? {
        Authorization: `Bearer ${normalizedToken}`,
      }
    : undefined;
};

const unwrap = <T>(response: { data: ApiResponse<T> }) => response.data.data;
const unwrapWithMeta = <T>(response: { data: ApiResponse<T> }) => response.data;

export type CursorPaginatedResult<T> = {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

const toQueryParams = (
  params?: Record<string, string | number | boolean | undefined>,
) => {
  const query = new URLSearchParams();
  if (!params) return query;

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    query.set(key, String(value));
  }

  return query;
};

export const hskQueryKeys = {
  courses: ["courses"] as const,
  courseBySlug: (slug: string) => ["course", slug] as const,
  courseLessons: (
    slug: string,
    params?: Record<string, string | number | boolean | undefined>,
  ) => ["course-lessons", slug, params ?? {}] as const,
  lessonBootstrap: (
    courseSlug: string,
    lessonOrder: number,
    include: "all" | "entry" = "all",
  ) => ["lesson-bootstrap", courseSlug, lessonOrder, include] as const,
  lessonById: (lessonId: string) => ["lesson", lessonId] as const,
  lessonVocabulary: (lessonId: string) =>
    ["lesson-vocabulary", lessonId] as const,
  lessonReadings: (lessonId: string) => ["lesson-readings", lessonId] as const,
  lessonGrammar: (lessonId: string) => ["lesson-grammar", lessonId] as const,
  lessonExercises: (lessonId: string) =>
    ["lesson-exercises", lessonId] as const,
  lessonCharacters: (lessonId: string) =>
    ["lesson-characters", lessonId] as const,
  curriculumContent: (section: CurriculumContentSectionId, lessonId: string) =>
    ["curriculum-content", section, lessonId] as const,
  dictionarySearch: (query: string, limit: number, hskLevel?: number) =>
    ["dictionary-search", query, limit, hskLevel ?? "all"] as const,
  adminList: (resource: string, query?: string) =>
    ["admin", resource, query ?? ""] as const,
};

export type CurriculumContentSectionId =
  | "readings"
  | "vocabulary"
  | "grammar"
  | "exercises";

const curriculumSectionToContentType: Record<
  CurriculumContentSectionId,
  ImportContentType
> = {
  readings: "reading",
  vocabulary: "vocabulary",
  grammar: "grammar",
  exercises: "exercises",
};

const DEFAULT_QUERY_STALE_TIME_MS = 60_000;
const DEFAULT_QUERY_GC_TIME_MS = 15 * 60_000;
const PUBLIC_CATALOG_STALE_TIME_MS = 60_000;
const LESSON_CONTENT_STALE_TIME_MS = 0;
const DICTIONARY_OFFLINE_CACHE_PREFIX = "hsk:dictionary:search:";
const DICTIONARY_OFFLINE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DICTIONARY_CHINESE_CHAR_PATTERN = /[\u3400-\u9fff]/;
const DICTIONARY_OFFLINE_CACHE_DB_NAME = "hsk-dictionary-cache";
const DICTIONARY_OFFLINE_CACHE_DB_VERSION = 1;
const DICTIONARY_OFFLINE_CACHE_STORE_NAME = "search-cache";
const DICTIONARY_PRELOAD_DEFAULT_QUERY = "你";
const DICTIONARY_PRELOAD_DEFAULT_LIMIT = 1;
const DICTIONARY_PRELOAD_STALE_TIME_MS = 5 * 60 * 1000;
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

const DICTIONARY_CACHE_BUILD_ID = resolveDictionaryCacheBuildId();

let dictionaryOfflineCacheDbPromise: Promise<IDBDatabase | null> | null = null;
const dictionaryPreloadInFlight = new Map<string, Promise<void>>();
let dictionaryDatasetPreloadPromise: Promise<void> | null = null;
let dictionarySessionDataset: DictionarySessionDatasetState = {
  status: "idle",
  entries: [],
  totalIndexedEntries: 0,
  loadedAt: 0,
  hskOnly: true,
};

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

function hasUsableOfflineDictionaryPayload(
  payload: IDictionarySearchResponse,
): boolean {
  return payload.items.length > 0 || payload.totalIndexedEntries > 0;
}

function buildDictionaryOfflineCacheKey(
  params: Required<Pick<IDictionarySearchParams, "query">> & {
    limit: number;
    hskLevel?: number;
  },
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

function normalizePinyinToneAgnostic(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ü/g, "u")
    .toLowerCase();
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
  params: Required<Pick<IDictionarySearchParams, "query">> & {
    limit: number;
    hskLevel?: number;
  },
): IDictionarySearchResponse | null {
  if (
    (dictionarySessionDataset.status !== "ready" &&
      dictionarySessionDataset.status !== "loading") ||
    dictionarySessionDataset.entries.length === 0
  ) {
    return null;
  }

  const query = params.query.trim();
  if (!query) {
    return null;
  }

  const startedAt = Date.now();
  const normalizedQuery = query.toLowerCase();
  const compactLatinQuery = compactLatinNumeric(
    normalizePinyinToneAgnostic(normalizedQuery),
  );
  const containsChinese = hasChineseCharacters(query);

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
    query,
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

async function fetchDictionaryPreloadChunk(params: {
  cursor: number;
  limit: number;
  hskOnly: boolean;
}): Promise<IDictionaryPreloadChunkResponse> {
  const search = toQueryParams(params).toString();
  const response = await apiClient.get<
    ApiResponse<IDictionaryPreloadChunkResponse>
  >(`/dictionary/preload?${search}`);
  return unwrap(response);
}

export type DictionaryDatasetPreloadParams = {
  limit?: number;
  hskOnly?: boolean;
};

function normalizeDictionaryDatasetPreloadParams(
  params?: DictionaryDatasetPreloadParams,
): {
  limit: number;
  hskOnly: boolean;
} {
  const rawLimit = params?.limit ?? DICTIONARY_DATASET_PRELOAD_LIMIT;
  const limit = Math.min(
    Math.max(Math.trunc(rawLimit), 50),
    DICTIONARY_DATASET_PRELOAD_MAX_LIMIT,
  );

  return {
    limit,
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
    let cursor: number | null = 0;
    let guard = 0;

    while (cursor != null && guard < 10_000) {
      guard += 1;

      const chunk = await fetchDictionaryPreloadChunk({
        cursor,
        limit: normalized.limit,
        hskOnly: normalized.hskOnly,
      });

      loadingState.totalIndexedEntries = chunk.totalIndexedEntries;
      for (const item of chunk.items) {
        loadingState.entries.push(toDictionarySessionSearchEntry(item));
      }

      if (chunk.nextCursor === cursor) {
        break;
      }

      cursor = chunk.nextCursor;

      if (cursor != null && typeof window !== "undefined") {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 0);
        });
      }
    }

    dictionarySessionDataset = {
      status: "ready",
      entries: loadingState.entries,
      totalIndexedEntries:
        loadingState.totalIndexedEntries || loadingState.entries.length,
      loadedAt: Date.now(),
      hskOnly: normalized.hskOnly,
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

function getStatusCodeFromError(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof (error as { response?: unknown }).response === "object" &&
    (error as { response?: unknown }).response !== null &&
    "status" in
      ((error as { response?: { status?: unknown } }).response as {
        status?: unknown;
      })
  ) {
    const status = (
      (error as { response?: { status?: unknown } }).response as {
        status?: unknown;
      }
    ).status;
    return typeof status === "number" ? status : undefined;
  }

  return undefined;
}

export function createHskQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_QUERY_STALE_TIME_MS,
        gcTime: DEFAULT_QUERY_GC_TIME_MS,
        retry: (failureCount, error) => {
          const status = getStatusCodeFromError(error);
          if (status !== undefined && status >= 400 && status < 500) {
            return false;
          }

          return failureCount < 2;
        },
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
      },
    },
  });
}

export async function fetchCourses(
  params?: Record<string, string | number | boolean | undefined>,
) {
  const response = await apiClient.get<ApiResponse<ICourse[]>>(
    `/courses?${toQueryParams(params).toString()}`,
  );
  return unwrap(response);
}

export async function fetchCoursesPage(
  params?: Record<string, string | number | boolean | undefined>,
): Promise<CursorPaginatedResult<ICourse>> {
  const response = await apiClient.get<ApiResponse<ICourse[]>>(
    `/courses?${toQueryParams(params).toString()}`,
  );
  const payload = unwrapWithMeta(response);
  const meta = payload.meta;

  return {
    items: payload.data,
    nextCursor:
      typeof meta?.nextCursor === "string" && meta.nextCursor.length > 0
        ? meta.nextCursor
        : null,
    hasMore: Boolean(meta?.hasMore),
    total: typeof meta?.total === "number" ? meta.total : payload.data.length,
    page: typeof meta?.page === "number" ? meta.page : 1,
    limit: typeof meta?.limit === "number" ? meta.limit : payload.data.length,
    totalPages: typeof meta?.totalPages === "number" ? meta.totalPages : 1,
  };
}

export async function fetchCourseBySlug(courseSlug: string) {
  const response = await apiClient.get<ApiResponse<ICourse>>(
    `/courses/${courseSlug}`,
  );
  return unwrap(response);
}

export async function fetchCourseLessons(
  courseSlug: string,
  params?: Record<string, string | number | boolean | undefined>,
) {
  const query = toQueryParams(params).toString();
  const suffix = query ? `?${query}` : "";

  const response = await apiClient.get<ApiResponse<ILesson[]>>(
    `/courses/${courseSlug}/lessons${suffix}`,
  );
  return unwrap(response);
}

export async function fetchLessonById(lessonId: string) {
  const response = await apiClient.get<ApiResponse<ILesson>>(
    `/lessons/${lessonId}`,
  );
  return unwrap(response);
}

export async function fetchLessonVocabulary(lessonId: string) {
  const response = await apiClient.get<ApiResponse<IVocabulary[]>>(
    `/lessons/${lessonId}/vocabulary`,
  );
  return unwrap(response);
}

export async function fetchLessonReadings(lessonId: string) {
  const response = await apiClient.get<ApiResponse<IReading[]>>(
    `/lessons/${lessonId}/readings`,
  );
  return unwrap(response);
}

export async function fetchLessonGrammar(lessonId: string) {
  const response = await apiClient.get<ApiResponse<IGrammar[]>>(
    `/lessons/${lessonId}/grammar`,
  );
  return unwrap(response);
}

export async function fetchLessonExercises(lessonId: string) {
  const response = await apiClient.get<ApiResponse<IExercise[]>>(
    `/lessons/${lessonId}/exercises`,
  );
  return unwrap(response);
}

export type { LessonCharacter };

export type LessonBootstrapIncludeMode = "all" | "entry";
export type LessonBootstrapLessonItem = Pick<ILesson, "_id" | "order">;

export async function fetchLessonCharacters(lessonId: string) {
  const response = await apiClient.get<ApiResponse<LessonCharacter[]>>(
    `/lessons/${lessonId}/characters`,
  );
  return unwrap(response);
}

export type LessonBootstrapPayload = {
  course: ICourse;
  lessons: LessonBootstrapLessonItem[];
  lesson: ILesson;
  vocabulary: IVocabulary[];
  exercises: IExercise[];
  readings?: IReading[];
  grammar?: IGrammar[];
  characters: LessonCharacter[];
};

export async function fetchLessonBootstrap(
  courseSlug: string,
  lessonOrder: number,
  options?: { include?: LessonBootstrapIncludeMode },
) {
  const query = toQueryParams({ include: options?.include }).toString();
  const suffix = query ? `?${query}` : "";

  const response = await apiClient.get<ApiResponse<LessonBootstrapPayload>>(
    `/courses/${courseSlug}/lessons/${lessonOrder}/bootstrap${suffix}`,
  );
  return unwrap(response);
}

export async function fetchDictionarySearch(
  params: IDictionarySearchParams,
  signal?: AbortSignal,
): Promise<IDictionarySearchResponse> {
  const query = params.query.trim();
  if (!query) {
    return {
      query: "",
      limit: params.limit ?? 12,
      source: "database",
      durationMs: 0,
      totalCandidates: 0,
      totalIndexedEntries: 0,
      items: [],
    };
  }

  const normalized = {
    query,
    limit: params.limit ?? 12,
    hskLevel: params.hskLevel,
  };

  const cacheKey = buildDictionaryOfflineCacheKey(normalized);
  const sessionCacheKey = buildDictionarySessionCacheKey(cacheKey);
  const search = toQueryParams({
    q: query,
    limit: normalized.limit,
    hskLevel: normalized.hskLevel,
  }).toString();

  const sessionPayload = readDictionarySessionCache(sessionCacheKey);
  if (sessionPayload && hasUsableOfflineDictionaryPayload(sessionPayload)) {
    return sessionPayload;
  }

  try {
    const response = await apiClient.get<
      ApiResponse<IDictionarySearchResponse>
    >(`/dictionary/search?${search}`, {
      signal,
    });
    const payload = unwrap(response);

    if (hasUsableOfflineDictionaryPayload(payload)) {
      writeDictionarySessionCache(sessionCacheKey, payload);
    }

    if (payload.source !== "offline-cache") {
      void writeDictionaryOfflineCache(cacheKey, payload);
      return payload;
    }

    const offlinePayload = await readDictionaryOfflineCache(cacheKey);
    if (offlinePayload && hasUsableOfflineDictionaryPayload(offlinePayload)) {
      writeDictionarySessionCache(sessionCacheKey, offlinePayload);
      return offlinePayload;
    }

    if (typeof navigator !== "undefined" && navigator.onLine) {
      throw new Error(
        "Dictionary API is currently unreachable. Start backend API to search live entries.",
      );
    }

    return payload;
  } catch (error) {
    const preloadedPayload = searchPreloadedDictionaryDataset(normalized);
    if (preloadedPayload && preloadedPayload.items.length > 0) {
      writeDictionarySessionCache(sessionCacheKey, preloadedPayload);
      return preloadedPayload;
    }

    const offlinePayload = await readDictionaryOfflineCache(cacheKey);
    if (offlinePayload && hasUsableOfflineDictionaryPayload(offlinePayload)) {
      writeDictionarySessionCache(sessionCacheKey, offlinePayload);
      return offlinePayload;
    }
    throw error;
  }
}

export function coursesQueryOptions(
  params?: Record<string, string | number | boolean | undefined>,
) {
  return {
    queryKey: [...hskQueryKeys.courses, params ?? {}],
    queryFn: () => fetchCourses(params),
    staleTime: PUBLIC_CATALOG_STALE_TIME_MS,
  } as const;
}

export function coursesPageQueryOptions(
  params?: Record<string, string | number | boolean | undefined>,
) {
  return {
    queryKey: ["courses-page", params ?? {}],
    queryFn: () => fetchCoursesPage(params),
    staleTime: PUBLIC_CATALOG_STALE_TIME_MS,
  } as const;
}

export function courseBySlugQueryOptions(courseSlug: string) {
  return {
    queryKey: hskQueryKeys.courseBySlug(courseSlug),
    queryFn: () => fetchCourseBySlug(courseSlug),
    staleTime: PUBLIC_CATALOG_STALE_TIME_MS,
  } as const;
}

export function courseLessonsQueryOptions(
  courseSlug: string,
  params?: Record<string, string | number | boolean | undefined>,
) {
  return {
    queryKey: hskQueryKeys.courseLessons(courseSlug, params),
    queryFn: () => fetchCourseLessons(courseSlug, params),
    staleTime: PUBLIC_CATALOG_STALE_TIME_MS,
  } as const;
}

export function lessonBootstrapQueryOptions(
  courseSlug: string,
  lessonOrder: number,
  options?: { include?: LessonBootstrapIncludeMode },
) {
  const include = options?.include ?? "all";

  return {
    queryKey: hskQueryKeys.lessonBootstrap(courseSlug, lessonOrder, include),
    queryFn: () => fetchLessonBootstrap(courseSlug, lessonOrder, { include }),
    staleTime: LESSON_CONTENT_STALE_TIME_MS,
  } as const;
}

export function lessonByIdQueryOptions(lessonId: string) {
  return {
    queryKey: hskQueryKeys.lessonById(lessonId),
    queryFn: () => fetchLessonById(lessonId),
    staleTime: PUBLIC_CATALOG_STALE_TIME_MS,
  } as const;
}

export function lessonVocabularyQueryOptions(lessonId: string) {
  return {
    queryKey: hskQueryKeys.lessonVocabulary(lessonId),
    queryFn: () => fetchLessonVocabulary(lessonId),
    staleTime: LESSON_CONTENT_STALE_TIME_MS,
  } as const;
}

export function lessonReadingsQueryOptions(lessonId: string) {
  return {
    queryKey: hskQueryKeys.lessonReadings(lessonId),
    queryFn: () => fetchLessonReadings(lessonId),
    staleTime: LESSON_CONTENT_STALE_TIME_MS,
  } as const;
}

export function lessonGrammarQueryOptions(lessonId: string) {
  return {
    queryKey: hskQueryKeys.lessonGrammar(lessonId),
    queryFn: () => fetchLessonGrammar(lessonId),
    staleTime: LESSON_CONTENT_STALE_TIME_MS,
  } as const;
}

export function lessonExercisesQueryOptions(lessonId: string) {
  return {
    queryKey: hskQueryKeys.lessonExercises(lessonId),
    queryFn: () => fetchLessonExercises(lessonId),
    staleTime: LESSON_CONTENT_STALE_TIME_MS,
  } as const;
}

export function lessonCharactersQueryOptions(lessonId: string) {
  return {
    queryKey: hskQueryKeys.lessonCharacters(lessonId),
    queryFn: () => fetchLessonCharacters(lessonId),
    staleTime: LESSON_CONTENT_STALE_TIME_MS,
  } as const;
}

export function dictionarySearchQueryOptions(params: IDictionarySearchParams) {
  const query = params.query.trim();
  const limit = params.limit ?? 12;

  return {
    queryKey: hskQueryKeys.dictionarySearch(query, limit, params.hskLevel),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      fetchDictionarySearch(
        {
          ...params,
          query,
          limit,
        },
        signal,
      ),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30 * 60_000,
  } as const;
}

export type DictionarySearchPreloadParams = {
  query?: string;
  limit?: number;
  hskLevel?: number;
};

function normalizeDictionarySearchPreloadParams(
  params?: DictionarySearchPreloadParams,
): Required<Pick<IDictionarySearchParams, "query">> & {
  limit: number;
  hskLevel?: number;
} {
  const query = (params?.query ?? DICTIONARY_PRELOAD_DEFAULT_QUERY).trim();

  return {
    query: query || DICTIONARY_PRELOAD_DEFAULT_QUERY,
    limit: params?.limit ?? DICTIONARY_PRELOAD_DEFAULT_LIMIT,
    hskLevel: params?.hskLevel,
  };
}

export async function preloadDictionarySearch(
  queryClient: QueryClient,
  params?: DictionarySearchPreloadParams,
): Promise<void> {
  const normalized = normalizeDictionarySearchPreloadParams(params);
  const queryKey = hskQueryKeys.dictionarySearch(
    normalized.query,
    normalized.limit,
    normalized.hskLevel,
  );

  const cachedState = queryClient.getQueryState(queryKey);
  if (
    cachedState?.status === "success" &&
    Date.now() - cachedState.dataUpdatedAt < DICTIONARY_PRELOAD_STALE_TIME_MS
  ) {
    return;
  }

  const inFlightKey = JSON.stringify(queryKey);
  const existing = dictionaryPreloadInFlight.get(inFlightKey);
  if (existing) {
    await existing;
    return;
  }

  const preloadPromise = queryClient
    .prefetchQuery({
      ...dictionarySearchQueryOptions({
        query: normalized.query,
        limit: normalized.limit,
        hskLevel: normalized.hskLevel,
      }),
      staleTime: DICTIONARY_PRELOAD_STALE_TIME_MS,
    })
    .catch(() => {
      // Ignore preload failures; interactive search falls back to on-demand fetching.
    })
    .finally(() => {
      dictionaryPreloadInFlight.delete(inFlightKey);
    });

  dictionaryPreloadInFlight.set(inFlightKey, preloadPromise);
  await preloadPromise;
}

export function useCoursesQuery(
  params?: Record<string, string | number | boolean | undefined>,
  options?: {
    enabled?: boolean;
    staleTime?: number;
    gcTime?: number;
    keepPreviousData?: boolean;
  },
) {
  const shouldKeepPreviousData = options?.keepPreviousData ?? false;
  const queryOptions = options
    ? {
        enabled: options.enabled,
        staleTime: options.staleTime,
        gcTime: options.gcTime,
      }
    : undefined;

  return useQuery({
    ...coursesQueryOptions(params),
    ...queryOptions,
    placeholderData: shouldKeepPreviousData ? keepPreviousData : undefined,
  });
}

export function useCoursesInfiniteQuery(
  params?: Record<string, string | number | boolean | undefined>,
  options?: {
    enabled?: boolean;
    staleTime?: number;
    gcTime?: number;
    initialCursor?: string | null;
    limit?: number;
  },
) {
  return useInfiniteQuery(coursesInfiniteQueryOptions(params, options));
}

export function coursesInfiniteQueryOptions(
  params?: Record<string, string | number | boolean | undefined>,
  options?: {
    enabled?: boolean;
    staleTime?: number;
    gcTime?: number;
    initialCursor?: string | null;
    limit?: number;
  },
) {
  const limit = options?.limit ?? 20;
  const initialCursor = options?.initialCursor ?? null;
  const requestedPagination = params?.pagination;
  const paginationMode =
    typeof requestedPagination === "string" &&
    requestedPagination.trim().length > 0
      ? requestedPagination
      : "cursor";

  return {
    queryKey: ["courses-infinite", params ?? {}, limit],
    initialPageParam: initialCursor,
    queryFn: ({ pageParam }: { pageParam: string | null | undefined }) =>
      fetchCoursesPage({
        ...(params ?? {}),
        pagination: paginationMode,
        limit,
        ...(pageParam ? { cursor: String(pageParam) } : {}),
      }),
    getNextPageParam: (lastPage: CursorPaginatedResult<ICourse>) =>
      lastPage.hasMore ? lastPage.nextCursor : undefined,
    enabled: options?.enabled,
    staleTime: options?.staleTime,
    gcTime: options?.gcTime,
  } as const;
}

export function useCourseBySlugQuery(courseSlug: string) {
  return useQuery({
    ...courseBySlugQueryOptions(courseSlug),
    enabled: Boolean(courseSlug),
  });
}

export function useDictionarySearchQuery(params: IDictionarySearchParams) {
  const query = params.query.trim();
  const limit = params.limit ?? 12;
  const canSearch = hasSufficientDictionarySearchInput(query);
  const placeholderPayload = canSearch
    ? searchPreloadedDictionaryDataset({
        query,
        limit,
        hskLevel: params.hskLevel,
      })
    : null;

  return useQuery({
    ...dictionarySearchQueryOptions(params),
    enabled: canSearch,
    placeholderData: (previousData) =>
      previousData ?? placeholderPayload ?? undefined,
  });
}

function hasSufficientDictionarySearchInput(query: string): boolean {
  const trimmed = query.trim();

  if (trimmed.length === 0) {
    return false;
  }

  if (DICTIONARY_CHINESE_CHAR_PATTERN.test(trimmed)) {
    return true;
  }

  return trimmed.replace(/\s+/g, "").length >= 2;
}

export function useAdminListQuery<T>(
  resourcePath: string,
  accessToken?: string,
  params?: Record<string, string | number | boolean | undefined>,
  options?: {
    enabled?: boolean;
    staleTime?: number;
    gcTime?: number;
  },
) {
  const query = toQueryParams(params).toString();
  const normalizedToken = normalizeAccessToken(accessToken);

  return useQuery({
    queryKey: hskQueryKeys.adminList(resourcePath, query),
    queryFn: async () => {
      const response = await apiClient.get<ApiResponse<T>>(
        `/admin/${resourcePath}?${query}`,
        {
          headers: authHeaders(accessToken),
        },
      );
      return unwrapWithMeta(response);
    },
    enabled: Boolean(normalizedToken) && (options?.enabled ?? true),
    staleTime: options?.staleTime,
    gcTime: options?.gcTime,
  });
}

export function curriculumContentQueryOptions<T>(
  section: CurriculumContentSectionId,
  lessonId: string,
  accessToken?: string,
  options?: {
    limit?: number;
    sort?: string;
  },
) {
  const normalizedLessonId = lessonId.trim();
  const normalizedToken = normalizeAccessToken(accessToken);
  const contentType = curriculumSectionToContentType[section];

  return {
    queryKey: hskQueryKeys.curriculumContent(section, normalizedLessonId),
    queryFn: () =>
      listAdminContent<T>(contentType, accessToken, {
        lesson: normalizedLessonId,
        sort: options?.sort ?? "order",
        limit: options?.limit ?? 500,
      }),
    enabled: Boolean(normalizedToken && normalizedLessonId),
  } as const;
}

export function useAdminMutation<TPayload, TResult>(
  config: {
    method: "post" | "patch" | "delete";
    path: string;
    accessToken?: string;
    invalidate?: QueryKey[];
    onSuccess?: (result: TResult) => void;
  },
  queryClient: QueryClient,
) {
  return useMutation({
    mutationFn: async (payload: TPayload) => {
      const requestConfig = {
        headers: authHeaders(config.accessToken),
      };

      if (config.method === "post") {
        const response = await apiClient.post<ApiResponse<TResult>>(
          config.path,
          payload,
          requestConfig,
        );
        return unwrap(response);
      }

      if (config.method === "patch") {
        const response = await apiClient.patch<ApiResponse<TResult>>(
          config.path,
          payload,
          requestConfig,
        );
        return unwrap(response);
      }

      const response = await apiClient.delete<ApiResponse<TResult>>(
        config.path,
        requestConfig,
      );
      return unwrap(response);
    },
    onSuccess: async (result) => {
      if (config.invalidate) {
        await Promise.all(
          config.invalidate.map((key) =>
            queryClient.invalidateQueries({ queryKey: key }),
          ),
        );
      }
      config.onSuccess?.(result);
    },
  });
}

export async function loginAdmin(email: string, password: string) {
  const response = await apiClient.post<
    ApiResponse<{ accessToken: string; user: IUser }>
  >("/auth/admin/login", {
    email,
    password,
  });
  return unwrap(response);
}

export async function loginLearner(email: string, password: string) {
  const response = await apiClient.post<
    ApiResponse<{ accessToken: string; user: IUser }>
  >("/auth/learner/login", {
    email,
    password,
  });
  return unwrap(response);
}

export async function registerLearner(payload: IRegisterLearnerPayload) {
  const response = await apiClient.post<
    ApiResponse<{ accessToken: string; user: IUser }>
  >("/auth/register", {
    ...payload,
    role: "learner",
  });
  return unwrap(response);
}

export async function requestPasswordReset(payload: IForgotPasswordPayload) {
  const response = await apiClient.post<ApiResponse<IForgotPasswordResult>>(
    "/auth/forgot-password",
    payload,
  );
  return unwrap(response);
}

export async function resetLearnerPassword(payload: IResetPasswordPayload) {
  const response = await apiClient.post<ApiResponse<null>>(
    "/auth/reset-password",
    payload,
  );
  return unwrap(response);
}

export async function fetchAuthMe(accessToken?: string) {
  const response = await apiClient.get<ApiResponse<IUser>>("/auth/me", {
    headers: authHeaders(accessToken),
  });
  return unwrap(response);
}

export async function startLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<{ sessionId: string }>>(
    "/activity/sessions",
    { sessionId, context },
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

async function updateLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  accessToken: string | undefined,
  action: "heartbeat" | "end",
) {
  const response = await apiClient.post<ApiResponse<{ sessionId: string }>>(
    `/activity/sessions/${sessionId}/${action}`,
    { sessionId, context },
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export function heartbeatLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  accessToken?: string,
) {
  return updateLearnerActivity(sessionId, context, accessToken, "heartbeat");
}

export function endLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  accessToken?: string,
) {
  return updateLearnerActivity(sessionId, context, accessToken, "end");
}

export async function fetchAdminActivity(
  accessToken?: string,
  params?: Record<string, string | number | boolean | undefined>,
) {
  const response = await apiClient.get<ApiResponse<AdminActivitySummary[]>>(
    `/admin/activity?${toQueryParams(params).toString()}`,
    { headers: authHeaders(accessToken) },
  );
  return { data: response.data.data, meta: response.data.meta };
}

export async function fetchAdminUserActivity(
  userId: string,
  accessToken?: string,
) {
  const response = await apiClient.get<ApiResponse<AdminActivitySession[]>>(
    `/admin/activity/${encodeURIComponent(userId)}`,
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export function useAdminUserActivityQuery(
  userId: string,
  accessToken?: string,
) {
  const normalizedUserId = userId.trim();
  return useQuery({
    queryKey: ["admin", "activity", normalizedUserId],
    queryFn: () => fetchAdminUserActivity(normalizedUserId, accessToken),
    enabled: Boolean(normalizedUserId && accessToken),
    staleTime: 15_000,
  });
}

export async function fetchUserThemePreference(accessToken?: string) {
  const response = await apiClient.get<ApiResponse<{ theme: ThemePreference }>>(
    "/users/preferences/theme",
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function updateUserThemePreference(
  theme: ThemePreference,
  accessToken?: string,
) {
  const response = await apiClient.put<ApiResponse<{ theme: ThemePreference }>>(
    "/users/preferences/theme",
    { theme },
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function logoutAuth(accessToken?: string) {
  const response = await apiClient.post<ApiResponse<null>>(
    "/auth/logout",
    {},
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function fetchLearners(
  accessToken?: string,
  params?: Record<string, string | number | boolean | undefined>,
) {
  const response = await apiClient.get<ApiResponse<IUser[]>>(
    `/users?${toQueryParams(params).toString()}`,
    {
      headers: authHeaders(accessToken),
    },
  );

  return {
    data: response.data.data,
    meta: response.data.meta,
  };
}

export async function createLearner(
  payload: ICreateLearnerPayload,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<IUser>>("/users", payload, {
    headers: authHeaders(accessToken),
  });
  return unwrap(response);
}

export async function updateLearner(
  learnerId: string,
  payload: IUpdateLearnerPayload,
  accessToken?: string,
) {
  const response = await apiClient.patch<ApiResponse<IUser>>(
    `/users/${learnerId}`,
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function submitLearnerFeedback(
  payload: ICreateLearnerFeedbackPayload,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<ILearnerFeedback>>(
    "/feedback",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function fetchAdminFeedback(
  accessToken?: string,
  params?: Record<string, string | number | boolean | undefined>,
) {
  const response = await apiClient.get<ApiResponse<ILearnerFeedback[]>>(
    `/admin/feedback?${toQueryParams(params).toString()}`,
    {
      headers: authHeaders(accessToken),
    },
  );

  return {
    data: response.data.data,
    meta: response.data.meta,
  };
}

export async function updateFeedbackStatus(
  feedbackId: string,
  payload: IUpdateFeedbackStatusPayload,
  accessToken?: string,
) {
  const response = await apiClient.patch<ApiResponse<ILearnerFeedback>>(
    `/admin/feedback/${feedbackId}/status`,
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function createCourse(
  payload: Partial<ICourse>,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<ICourse>>(
    "/admin/courses",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function updateCourse(
  id: string,
  payload: Partial<ICourse>,
  accessToken?: string,
) {
  const response = await apiClient.patch<ApiResponse<ICourse>>(
    `/admin/courses/${id}`,
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function toggleCoursePublish(id: string, accessToken?: string) {
  const response = await apiClient.patch<ApiResponse<ICourse>>(
    `/admin/courses/${id}/publish`,
    {},
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function deleteCourse(id: string, accessToken?: string) {
  const response = await apiClient.delete<ApiResponse<null>>(
    `/admin/courses/${id}`,
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function createLesson(
  payload: Partial<ILesson>,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<ILesson>>(
    "/admin/lessons",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function updateLesson(
  id: string,
  payload: Partial<ILesson>,
  accessToken?: string,
) {
  const response = await apiClient.patch<ApiResponse<ILesson>>(
    `/admin/lessons/${id}`,
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function toggleLessonPublish(id: string, accessToken?: string) {
  const response = await apiClient.patch<ApiResponse<ILesson>>(
    `/admin/lessons/${id}/publish`,
    {},
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

export async function deleteLesson(id: string, accessToken?: string) {
  const response = await apiClient.delete<ApiResponse<null>>(
    `/admin/lessons/${id}`,
    {
      headers: authHeaders(accessToken),
    },
  );
  return unwrap(response);
}

const contentResourcePath: Record<ImportContentType, string> = {
  vocabulary: "vocabulary",
  reading: "readings",
  grammar: "grammar",
  exercises: "exercises",
};

export async function listAdminContent<T>(
  contentType: ImportContentType,
  accessToken?: string,
  params?: Record<string, string | number | boolean | undefined>,
) {
  const query = toQueryParams(params).toString();
  const response = await apiClient.get<ApiResponse<T>>(
    `/admin/${contentResourcePath[contentType]}?${query}`,
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export async function createAdminContent<T>(
  contentType: ImportContentType,
  payload: Record<string, unknown>,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<T>>(
    `/admin/${contentResourcePath[contentType]}`,
    payload,
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export async function updateAdminContent<T>(
  contentType: ImportContentType,
  id: string,
  payload: Record<string, unknown>,
  accessToken?: string,
) {
  const response = await apiClient.patch<ApiResponse<T>>(
    `/admin/${contentResourcePath[contentType]}/${id}`,
    payload,
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export async function deleteAdminContent(
  contentType: ImportContentType,
  id: string,
  accessToken?: string,
) {
  const response = await apiClient.delete<ApiResponse<null>>(
    `/admin/${contentResourcePath[contentType]}/${id}`,
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export type GenerateLessonAudioPayload = {
  course: string;
  lesson?: string;
  voice?: string;
  forceRegenerate?: boolean;
};

async function generateLessonAudioByResourcePath(
  resourcePath: "vocabulary" | "readings" | "grammar",
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  const response = await apiClient.post<
    ApiResponse<LessonAudioGenerationResult>
  >(`/admin/${resourcePath}/generate-audio`, payload, {
    headers: authHeaders(accessToken),
  });

  return unwrap(response);
}

export async function generateVocabularyLessonAudio(
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  return generateLessonAudioByResourcePath("vocabulary", payload, accessToken);
}

export async function generateReadingLessonAudio(
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  return generateLessonAudioByResourcePath("readings", payload, accessToken);
}

export async function generateGrammarLessonAudio(
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  return generateLessonAudioByResourcePath("grammar", payload, accessToken);
}

async function startLessonAudioJobByResourcePath(
  resourcePath: "vocabulary" | "readings" | "grammar",
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<LessonAudioGenerationJob>>(
    `/admin/${resourcePath}/generate-audio/job`,
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function startVocabularyLessonAudioJob(
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  return startLessonAudioJobByResourcePath("vocabulary", payload, accessToken);
}

export async function startReadingLessonAudioJob(
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  return startLessonAudioJobByResourcePath("readings", payload, accessToken);
}

export async function startGrammarLessonAudioJob(
  payload: GenerateLessonAudioPayload,
  accessToken?: string,
) {
  return startLessonAudioJobByResourcePath("grammar", payload, accessToken);
}

async function getLessonAudioJobByResourcePath(
  resourcePath: "vocabulary" | "readings" | "grammar",
  jobId: string,
  accessToken?: string,
) {
  const response = await apiClient.get<ApiResponse<LessonAudioGenerationJob>>(
    `/admin/${resourcePath}/generate-audio/job/${jobId}`,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function getVocabularyLessonAudioJob(
  jobId: string,
  accessToken?: string,
) {
  return getLessonAudioJobByResourcePath("vocabulary", jobId, accessToken);
}

export async function getReadingLessonAudioJob(
  jobId: string,
  accessToken?: string,
) {
  return getLessonAudioJobByResourcePath("readings", jobId, accessToken);
}

export async function getGrammarLessonAudioJob(
  jobId: string,
  accessToken?: string,
) {
  return getLessonAudioJobByResourcePath("grammar", jobId, accessToken);
}

async function retryLessonAudioJobByResourcePath(
  resourcePath: "vocabulary" | "readings" | "grammar",
  jobId: string,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<LessonAudioGenerationJob>>(
    `/admin/${resourcePath}/generate-audio/job/${jobId}/retry-failed`,
    {},
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function retryVocabularyLessonAudioJob(
  jobId: string,
  accessToken?: string,
) {
  return retryLessonAudioJobByResourcePath("vocabulary", jobId, accessToken);
}

export async function retryReadingLessonAudioJob(
  jobId: string,
  accessToken?: string,
) {
  return retryLessonAudioJobByResourcePath("readings", jobId, accessToken);
}

export async function retryGrammarLessonAudioJob(
  jobId: string,
  accessToken?: string,
) {
  return retryLessonAudioJobByResourcePath("grammar", jobId, accessToken);
}

export async function importLessonContent<TItem>(
  contentType: ImportContentType,
  payload: IImportPayload<TItem>,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<IImportResult>>(
    `/admin/import/${contentType}`,
    payload,
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export async function exportLessonContent(
  contentType: ImportContentType,
  courseSlug: string,
  lessonOrder: number,
  accessToken?: string,
) {
  const response = await apiClient.get<
    ApiResponse<{
      schemaVersion: number;
      courseSlug: string;
      lessonOrder: number;
      contentType: ImportContentType;
      items: unknown[];
    }>
  >(
    `/admin/import/${contentType}?courseSlug=${courseSlug}&lessonOrder=${lessonOrder}`,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function parseRearrangeWordsAutoFill(
  input: string,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<ExerciseAutoFillResponse>>(
    "/admin/exercises/rearrange-words/auto-fill",
    { input },
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export type UploadMediaType = "image" | "audio";

export type UploadMediaOptions = {
  mediaType?: UploadMediaType;
  source?: string;
  purpose?: string;
  scopeKey?: string;
};

export type FindUploadedAudioParams = {
  fileName: string;
  source?: string;
  purpose?: string;
  scopeKey?: string;
};

export type UploadMediaResponse = {
  publicId: string;
  url: string;
  mediaType: UploadMediaType;
  folder: string;
  format?: string;
  bytes: number;
};

export type DirectMediaUploadSignature = {
  apiKey: string;
  cloudName: string;
  resourceType: "video";
  folder: string;
  public_id: string;
  tags: string;
  timestamp: number;
  signature: string;
  format: string;
};

export type SynthesizeAudioOptions = {
  text: string;
  source?: string;
  purpose?: string;
  voice?: string;
  rate?: string;
  volume?: string;
  pitch?: string;
};

function inferMediaType(file: File): UploadMediaType | undefined {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("audio/")) return "audio";
  return undefined;
}

export async function uploadMedia(
  file: File,
  accessToken?: string,
  options?: UploadMediaOptions,
) {
  const formData = new FormData();
  formData.append("file", file);

  const mediaType = options?.mediaType ?? inferMediaType(file);
  if (mediaType) formData.append("mediaType", mediaType);
  if (options?.source) formData.append("source", options.source);
  if (options?.purpose) formData.append("purpose", options.purpose);
  if (options?.scopeKey) formData.append("scopeKey", options.scopeKey);

  const uploadPurposeHint = options?.purpose?.trim();
  const uploadQuery = toQueryParams({
    ...(uploadPurposeHint ? { purpose: uploadPurposeHint } : {}),
  }).toString();
  const uploadPath = uploadQuery
    ? `/media/upload?${uploadQuery}`
    : "/media/upload";

  const response = await apiClient.post<ApiResponse<UploadMediaResponse>>(
    uploadPath,
    formData,
    {
      headers: {
        ...authHeaders(accessToken),
        "Content-Type": "multipart/form-data",
      },
    },
  );

  return unwrap(response);
}

export async function deleteAnnouncementMedia(
  publicIds: string[],
  accessToken?: string,
): Promise<{ deletedPublicIds: string[] }> {
  const response = await apiClient.post<
    ApiResponse<{ deletedPublicIds: string[] }>
  >(
    "/media/announcements/delete",
    { publicIds },
    { headers: authHeaders(accessToken) },
  );
  return unwrap(response);
}

export async function createDirectMediaUploadSignature(
  fileName: string,
  accessToken?: string,
  options?: UploadMediaOptions,
): Promise<DirectMediaUploadSignature> {
  const response = await apiClient.post<
    ApiResponse<DirectMediaUploadSignature>
  >(
    "/media/upload-signature",
    {
      originalFileName: fileName,
      source: options?.source,
      purpose: options?.purpose,
      scopeKey: options?.scopeKey,
    },
    { headers: authHeaders(accessToken) },
  );

  return unwrap(response);
}

export async function uploadMediaDirect(
  file: File,
  signature: DirectMediaUploadSignature,
): Promise<UploadMediaResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signature.apiKey);
  formData.append("folder", signature.folder);
  formData.append("public_id", signature.public_id);
  formData.append("tags", signature.tags);
  formData.append("timestamp", String(signature.timestamp));
  formData.append("signature", signature.signature);
  formData.append("format", signature.format);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${signature.cloudName}/${signature.resourceType}/upload`,
    { method: "POST", body: formData },
  );
  const payload = (await response.json()) as {
    secure_url?: string;
    public_id?: string;
    bytes?: number;
    format?: string;
    error?: { message?: string };
  };
  if (!response.ok || !payload.secure_url || !payload.public_id) {
    throw new Error(payload.error?.message ?? "Cloudinary upload failed");
  }

  return {
    publicId: payload.public_id,
    url: payload.secure_url,
    mediaType: "audio",
    folder: signature.folder,
    format: payload.format,
    bytes: payload.bytes ?? file.size,
  };
}

export async function findUploadedAudio(
  params: FindUploadedAudioParams,
  accessToken?: string,
) {
  const fileName = params.fileName.trim();
  if (!fileName) {
    throw new Error("fileName is required to find uploaded audio");
  }

  const query = toQueryParams({
    fileName,
    source: params.source,
    purpose: params.purpose,
    scopeKey: params.scopeKey,
  }).toString();

  const response = await apiClient.get<ApiResponse<UploadMediaResponse | null>>(
    `/media/find-uploaded-audio?${query}`,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function synthesizeAudio(
  options: SynthesizeAudioOptions,
  accessToken?: string,
) {
  const text = options.text.trim();
  if (!text) {
    throw new Error("Text is required to synthesize audio");
  }

  const payload = {
    ...options,
    text,
  };

  const response = await apiClient.post<ApiResponse<UploadMediaResponse>>(
    "/media/synthesize",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function fetchMyProgress(courseId: string, accessToken?: string) {
  const response = await apiClient.get<ApiResponse<IUserProgress | null>>(
    `/progress/me?course=${courseId}`,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function fetchCourseProgressSummary(
  courseId: string,
  accessToken?: string,
) {
  const response = await apiClient.get<
    ApiResponse<IProgressCourseSummary | null>
  >(`/progress/summary?course=${courseId}`, {
    headers: authHeaders(accessToken),
  });

  return unwrap(response);
}

export async function fetchLessonProgressDetail(
  courseId: string,
  lessonId: string,
  accessToken?: string,
) {
  const response = await apiClient.get<
    ApiResponse<IProgressLessonDetail | null>
  >(`/progress/lesson?course=${courseId}&lesson=${lessonId}`, {
    headers: authHeaders(accessToken),
  });

  return unwrap(response);
}

export async function trackLessonTabProgress(
  payload: ITrackLessonTabProgressPayload,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<IUserProgress>>(
    "/progress/lesson-tab",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function trackExerciseAttemptProgress(
  payload: ITrackExerciseAttemptPayload,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<IUserProgress>>(
    "/progress/exercise-attempt",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function trackExerciseAttemptBatchProgress(
  payload: ITrackExerciseAttemptBatchPayload,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<IUserProgress>>(
    "/progress/exercise-attempts/batch",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}

export async function markLessonCompleteProgress(
  payload: IMarkLessonCompletePayload,
  accessToken?: string,
) {
  const response = await apiClient.post<ApiResponse<IUserProgress>>(
    "/progress/lesson-complete",
    payload,
    {
      headers: authHeaders(accessToken),
    },
  );

  return unwrap(response);
}
