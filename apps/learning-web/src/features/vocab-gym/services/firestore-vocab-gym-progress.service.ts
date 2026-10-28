import type {
  ID,
  IVocabGymCloudState,
  IVocabGymHistoryItem,
  IVocabGymPracticeConfig,
  IVocabGymSettings,
  IVocabGymTodayState,
  IVocabGymWordReview,
  IVocabGymWeakQueueItem,
  VocabGymLessonSelectionMode,
} from "@repo/types";
import {
  doc,
  getDoc,
  getDocFromCache,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";
import { SESSION_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

const USERS_COLLECTION = "users";
const USER_PROGRESS_SUBCOLLECTION = "progress";
const VOCAB_GYM_PROGRESS_ID = "vocab-gym";
const VOCAB_GYM_LESSON_KEY = "__vocabGym";

const HISTORY_LIMIT = 14;
const WEAK_QUEUE_LIMIT = 200;
const TODAY_WORD_LIMIT = 80;
const SOURCE_COURSE_LIMIT = 9;
const PRACTICES_LIMIT = 30;
export const VOCAB_GYM_WORD_LIMIT = 1_500;
const PRACTICE_TARGET_COUNT_MIN = 1;
const PRACTICE_TARGET_COUNT_MAX = 10_000;
const DAILY_LIMIT_MIN = 1;
const DAILY_LIMIT_MAX = 80;
const FIRESTORE_IO_TIMEOUT_MS = 10_000;
const CLOUD_STATE_CACHE_STALE_TIME_MS = SESSION_QUERY_STALE_TIME_MS;
const LOCAL_STATE_STORAGE_PREFIX = "hsk.vocabGym.cloudState.";
const LOCAL_STATE_STORAGE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1_000;

const HHMM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

type JsonRecord = Record<string, unknown>;
type CachedCloudState = {
  data: IVocabGymCloudState | null;
  updatedAt: number;
};

const cloudStateCache = new Map<ID, CachedCloudState>();
const cloudStateInflight = new Map<ID, Promise<IVocabGymCloudState | null>>();
const cloudStateSaveQueue = new Map<ID, Promise<IVocabGymCloudState>>();

function getLocalStateStorageKey(userId: ID): string {
  return `${LOCAL_STATE_STORAGE_PREFIX}${userId}`;
}

function persistLocalCloudState(
  userId: ID,
  data: IVocabGymCloudState | null,
): void {
  if (typeof window === "undefined") {
    return;
  }

  const storageKey = getLocalStateStorageKey(userId);

  if (!data) {
    window.localStorage.removeItem(storageKey);
    return;
  }

  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        updatedAt: Date.now(),
        data,
      }),
    );
  } catch {
    // Ignore local storage quota/availability failures.
  }
}

function readLocalCloudState(userId: ID): IVocabGymCloudState | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(getLocalStateStorageKey(userId));
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || !isRecord(parsed.data)) {
      return null;
    }

    const updatedAt = normalizeInteger(parsed.updatedAt, 0);
    if (
      Number.isFinite(updatedAt) &&
      updatedAt > 0 &&
      Date.now() - updatedAt > LOCAL_STATE_STORAGE_MAX_AGE_MS
    ) {
      window.localStorage.removeItem(getLocalStateStorageKey(userId));
      return null;
    }

    return normalizeCloudState(parsed.data);
  } catch {
    return null;
  }
}

function buildTimeoutError(operation: string): Error {
  return new Error(
    `Timed out while trying to ${operation}. Please check your connection and retry.`,
  );
}

function isTransientFirestoreWriteError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }

  if (!error || typeof error !== "object") {
    return false;
  }

  const code = (error as { code?: unknown }).code;
  if (code === "unavailable" || code === "deadline-exceeded") {
    return true;
  }

  const message = (error as { message?: unknown }).message;
  return (
    typeof message === "string" &&
    /timed out while trying to save vocab gym progress/i.test(message)
  );
}

function isFresh(updatedAt: number, staleTimeMs: number): boolean {
  return Date.now() - updatedAt <= staleTimeMs;
}

function setCachedCloudState(
  userId: ID,
  data: IVocabGymCloudState | null,
): IVocabGymCloudState | null {
  cloudStateCache.set(userId, {
    data,
    updatedAt: Date.now(),
  });
  persistLocalCloudState(userId, data);

  return data;
}

async function withFirestoreTimeout<T>(
  promise: Promise<T>,
  operation: string,
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(buildTimeoutError(operation));
        }, FIRESTORE_IO_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

function resolveSafeTimeZone(timeZone: string): string {
  const normalized = normalizeString(timeZone, "");
  if (!normalized) {
    return "UTC";
  }

  try {
    const probe = new Intl.DateTimeFormat("en-US", {
      timeZone: normalized,
      year: "numeric",
    });

    probe.format(new Date());
    return normalized;
  } catch {
    return "UTC";
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function removeUndefinedFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) =>
      entry === undefined ? null : removeUndefinedFields(entry),
    );
  }

  if (!isRecord(value)) return value;

  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .map(([key, entry]) => [key, removeUndefinedFields(entry)]),
  );
}

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

export function parseVocabGymReminderTimeToMinutes(
  hhmm: string,
): number | null {
  const normalized = normalizeString(hhmm, "");
  if (!HHMM_PATTERN.test(normalized)) {
    return null;
  }

  const [hourPart, minutePart] = normalized.split(":");
  const hour = Number.parseInt(hourPart ?? "", 10);
  const minute = Number.parseInt(minutePart ?? "", 10);

  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    return null;
  }

  return hour * 60 + minute;
}

export function getVocabGymDateKey(options?: {
  date?: Date;
  timeZone?: string;
}): string {
  const date = options?.date ?? new Date();
  const timeZone = resolveSafeTimeZone(options?.timeZone ?? "UTC");

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    return date.toISOString().slice(0, 10);
  }

  return `${year}-${month}-${day}`;
}

export function getVocabGymTimeZoneMinutes(options?: {
  date?: Date;
  timeZone?: string;
}): number {
  const date = options?.date ?? new Date();
  const timeZone = resolveSafeTimeZone(options?.timeZone ?? "UTC");

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  });

  const parts = formatter.formatToParts(date);
  const hour = Number.parseInt(
    parts.find((part) => part.type === "hour")?.value ?? "0",
    10,
  );
  const minute = Number.parseInt(
    parts.find((part) => part.type === "minute")?.value ?? "0",
    10,
  );

  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    return 0;
  }

  return hour * 60 + minute;
}

function normalizeOptionalString(value: unknown): string | undefined {
  const normalized = normalizeString(value, "");
  return normalized || undefined;
}

function normalizeNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return fallback;
}

function normalizeInteger(value: unknown, fallback = 0): number {
  return Math.trunc(normalizeNumber(value, fallback));
}

function normalizeStringArray(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const deduplicated = Array.from(
    new Set(
      value
        .map((entry) => normalizeString(entry, ""))
        .filter((entry) => Boolean(entry)),
    ),
  );

  return deduplicated.slice(0, Math.max(0, maxItems));
}

function resolveDefaultTimezone(): string {
  if (typeof window === "undefined") {
    return "UTC";
  }

  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return normalizeString(timeZone, "UTC") || "UTC";
  } catch {
    return "UTC";
  }
}

export const DEFAULT_VOCAB_GYM_SETTINGS: IVocabGymSettings = {
  reminderEnabled: true,
  reminderTimeHHmm: "20:00",
  reminderTimezone: resolveDefaultTimezone(),
  dailyLimit: 12,
  orderMode: "lesson",
  sourceMode: "mixed",
  sourceCourseIds: [],
  flashDefaultDirection: "zh-en",
};

export const DEFAULT_VOCAB_GYM_STATE: IVocabGymCloudState = {
  settings: DEFAULT_VOCAB_GYM_SETTINGS,
  today: {
    dateKey: "",
    plannedWordIds: [],
    completedWordIds: [],
    wrongWordIds: [],
    reminderSnoozedUntil: null,
    reminderLastShownDateKey: null,
  },
  history14: [],
  streak: {
    current: 0,
    best: 0,
    lastCompletedDateKey: null,
  },
  weakQueue: [],
  practices: [],
  wordReviews: {},
};

function normalizeOrderMode(value: unknown): IVocabGymSettings["orderMode"] {
  return value === "random" || value === "alpha-asc" || value === "alpha-desc"
    ? value
    : "lesson";
}

function normalizeSourceMode(value: unknown): IVocabGymSettings["sourceMode"] {
  return value === "single-course" || value === "course-range"
    ? value
    : "mixed";
}

function normalizeFlashDirection(
  value: unknown,
): IVocabGymSettings["flashDefaultDirection"] {
  return value === "en-zh" || value === "pinyin-zh" ? value : "zh-en";
}

function normalizeReminderTime(value: unknown): string {
  const candidate = normalizeString(value, "");
  return HHMM_PATTERN.test(candidate) ? candidate : "20:00";
}

function normalizeSettings(value: unknown): IVocabGymSettings {
  const data = isRecord(value) ? value : {};

  return {
    reminderEnabled:
      typeof data.reminderEnabled === "boolean" ? data.reminderEnabled : true,
    reminderTimeHHmm: normalizeReminderTime(data.reminderTimeHHmm),
    reminderTimezone:
      normalizeString(data.reminderTimezone, "") || resolveDefaultTimezone(),
    dailyLimit: Math.min(
      DAILY_LIMIT_MAX,
      Math.max(DAILY_LIMIT_MIN, normalizeInteger(data.dailyLimit, 12)),
    ),
    orderMode: normalizeOrderMode(data.orderMode),
    sourceMode: normalizeSourceMode(data.sourceMode),
    sourceCourseIds: normalizeStringArray(
      data.sourceCourseIds,
      SOURCE_COURSE_LIMIT,
    ),
    flashDefaultDirection: normalizeFlashDirection(data.flashDefaultDirection),
  };
}

function normalizeToday(value: unknown): IVocabGymTodayState {
  const data = isRecord(value) ? value : {};

  return {
    dateKey: normalizeString(data.dateKey, ""),
    plannedWordIds: normalizeStringArray(data.plannedWordIds, TODAY_WORD_LIMIT),
    completedWordIds: normalizeStringArray(
      data.completedWordIds,
      TODAY_WORD_LIMIT,
    ),
    wrongWordIds: normalizeStringArray(data.wrongWordIds, TODAY_WORD_LIMIT),
    reminderSnoozedUntil:
      normalizeOptionalString(data.reminderSnoozedUntil) ?? null,
    reminderLastShownDateKey:
      normalizeOptionalString(data.reminderLastShownDateKey) ?? null,
  };
}

function normalizeHistoryItem(value: unknown): IVocabGymHistoryItem | null {
  if (!isRecord(value)) {
    return null;
  }

  const mode =
    value.mode === "flash-flow" || value.mode === "bootcamp"
      ? value.mode
      : "daily-dose";

  const dateKey = normalizeString(value.dateKey, "");
  if (!dateKey) {
    return null;
  }

  return {
    dateKey,
    goalCount: Math.max(0, normalizeInteger(value.goalCount, 0)),
    completedCount: Math.max(0, normalizeInteger(value.completedCount, 0)),
    mode,
    updatedAt: normalizeString(value.updatedAt, new Date().toISOString()),
  };
}

function normalizeHistory(value: unknown): IVocabGymHistoryItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const mapped = value
    .map((item) => normalizeHistoryItem(item))
    .filter((item): item is IVocabGymHistoryItem => Boolean(item));

  return mapped.slice(0, HISTORY_LIMIT);
}

function normalizeWeakQueueItem(value: unknown): IVocabGymWeakQueueItem | null {
  if (!isRecord(value)) {
    return null;
  }

  const wordId = normalizeString(value.wordId, "");
  const courseId = normalizeString(value.courseId, "");
  const lessonId = normalizeString(value.lessonId, "");

  if (!wordId || !courseId || !lessonId) {
    return null;
  }

  return {
    wordId,
    courseId,
    lessonId,
    score: Math.max(0, normalizeInteger(value.score, 0)),
    updatedAt: normalizeString(value.updatedAt, new Date().toISOString()),
  };
}

function normalizeWeakQueue(value: unknown): IVocabGymWeakQueueItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const mapped = value
    .map((item) => normalizeWeakQueueItem(item))
    .filter((item): item is IVocabGymWeakQueueItem => Boolean(item));

  return mapped.slice(0, WEAK_QUEUE_LIMIT);
}

function normalizeLessonSelectionMode(
  value: unknown,
): VocabGymLessonSelectionMode {
  if (value === "single" || value === "multiple" || value === "range") {
    return value;
  }

  return "all";
}

function normalizePracticeItem(value: unknown): IVocabGymPracticeConfig | null {
  if (!isRecord(value)) {
    return null;
  }

  const id = normalizeString(value.id, "");
  if (!id) {
    return null;
  }

  const name = normalizeString(value.name, "") || "Saved practice";
  const targetCount = Math.min(
    PRACTICE_TARGET_COUNT_MAX,
    Math.max(
      PRACTICE_TARGET_COUNT_MIN,
      normalizeInteger(value.targetCount, 20),
    ),
  );
  const courseIds = normalizeStringArray(value.courseIds, SOURCE_COURSE_LIMIT);
  const lessonSelectionMode = normalizeLessonSelectionMode(
    value.lessonSelectionMode,
  );
  const lessonIds = normalizeStringArray(value.lessonIds, 200);

  const lessonRangeStartId = normalizeOptionalString(value.lessonRangeStartId);
  const lessonRangeEndId = normalizeOptionalString(value.lessonRangeEndId);
  const vocabularyOrder = normalizeStringArray(value.vocabularyOrder, 10_000);
  const currentVocabularyId = normalizeOptionalString(
    value.currentVocabularyId,
  );
  const wordRatings = normalizeWordRatings(value.wordRatings);
  const orderMode =
    value.orderMode === "random" ||
    value.orderMode === "alpha-asc" ||
    value.orderMode === "alpha-desc"
      ? value.orderMode
      : "lesson";
  const direction =
    value.direction === "en-zh" || value.direction === "pinyin-zh"
      ? value.direction
      : "zh-en";
  const completedAt = normalizeOptionalString(value.completedAt) ?? null;

  const createdAt =
    normalizeString(value.createdAt, "") || new Date().toISOString();
  const updatedAt = normalizeString(value.updatedAt, "") || createdAt;

  return {
    id,
    name,
    targetCount,
    courseIds,
    lessonSelectionMode,
    lessonIds,
    lessonRangeStartId: lessonRangeStartId ?? null,
    lessonRangeEndId: lessonRangeEndId ?? null,
    orderMode,
    ...(vocabularyOrder.length > 0 ? { vocabularyOrder } : {}),
    currentVocabularyId: currentVocabularyId ?? null,
    ...(Object.keys(wordRatings).length > 0 ? { wordRatings } : {}),
    direction,
    completedAt,
    createdAt,
    updatedAt,
  };
}

function normalizeWordRatings(
  value: unknown,
): Record<ID, "again" | "hard" | "good" | "easy"> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter((entry): entry is [string, "again" | "hard" | "good" | "easy"] =>
        ["again", "hard", "good", "easy"].includes(String(entry[1])),
      )
      .slice(0, 10_000),
  );
}

function normalizePractices(value: unknown): IVocabGymPracticeConfig[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const mapped = value
    .map((entry) => normalizePracticeItem(entry))
    .filter((entry): entry is IVocabGymPracticeConfig => Boolean(entry));

  const deduplicated = new Map<ID, IVocabGymPracticeConfig>();
  for (const practice of mapped) {
    deduplicated.set(practice.id, practice);
  }

  return Array.from(deduplicated.values())
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, PRACTICES_LIMIT);
}

function normalizeWordReviews(value: unknown): Record<ID, IVocabGymWordReview> {
  if (!isRecord(value)) return {};
  const entries = Object.entries(value).flatMap(([wordId, raw]) => {
    if (!wordId || !isRecord(raw)) return [];
    const rating = raw.lastRating;
    if (
      rating !== undefined &&
      !["again", "hard", "good", "easy"].includes(String(rating))
    ) {
      return [];
    }
    const review: IVocabGymWordReview = {
      repetitions: Math.max(0, normalizeInteger(raw.repetitions, 0)),
      intervalDays: Math.max(0, normalizeNumber(raw.intervalDays, 0)),
      easeFactor: Math.max(1.3, normalizeNumber(raw.easeFactor, 2.5)),
      dueAt: normalizeString(raw.dueAt, ""),
      lastReviewedAt: normalizeString(raw.lastReviewedAt, ""),
      ...(rating
        ? { lastRating: rating as IVocabGymWordReview["lastRating"] }
        : {}),
    };
    if (!review.dueAt || !review.lastReviewedAt) return [];
    return [[wordId, review] as const];
  });
  return Object.fromEntries(
    entries
      .sort((left, right) =>
        right[1].lastReviewedAt.localeCompare(left[1].lastReviewedAt),
      )
      .slice(0, VOCAB_GYM_WORD_LIMIT),
  );
}

function normalizeCloudState(value: unknown): IVocabGymCloudState {
  if (!isRecord(value)) {
    return DEFAULT_VOCAB_GYM_STATE;
  }

  const streakSource = isRecord(value.streak) ? value.streak : {};
  const currentStreak = Math.max(0, normalizeInteger(streakSource.current, 0));
  const bestStreak = Math.max(
    currentStreak,
    Math.max(0, normalizeInteger(streakSource.best, 0)),
  );

  return {
    settings: normalizeSettings(value.settings),
    today: normalizeToday(value.today),
    history14: normalizeHistory(value.history14),
    streak: {
      current: currentStreak,
      best: bestStreak,
      lastCompletedDateKey:
        normalizeOptionalString(streakSource.lastCompletedDateKey) ?? null,
    },
    weakQueue: normalizeWeakQueue(value.weakQueue),
    practices: normalizePractices(value.practices),
    wordReviews: normalizeWordReviews(value.wordReviews),
  };
}

function mergeState(
  current: IVocabGymCloudState,
  patch: Partial<IVocabGymCloudState>,
): IVocabGymCloudState {
  const merged: IVocabGymCloudState = {
    settings: {
      ...current.settings,
      ...(patch.settings ?? {}),
    },
    today: {
      ...current.today,
      ...(patch.today ?? {}),
    },
    history14: patch.history14 ?? current.history14,
    streak: {
      ...current.streak,
      ...(patch.streak ?? {}),
    },
    weakQueue: patch.weakQueue ?? current.weakQueue,
    practices: patch.practices ?? current.practices,
    wordReviews: patch.wordReviews ?? current.wordReviews,
  };

  return normalizeCloudState(merged);
}

function getVocabGymProgressRef(userId: string) {
  return doc(
    firestoreDb,
    USERS_COLLECTION,
    userId,
    USER_PROGRESS_SUBCOLLECTION,
    VOCAB_GYM_PROGRESS_ID,
  );
}

function extractRawCloudStateFromProgressDoc(data: unknown): unknown {
  if (!isRecord(data)) {
    return null;
  }

  const lessons = isRecord(data.lessons) ? data.lessons : null;
  if (!lessons) {
    return null;
  }

  return lessons[VOCAB_GYM_LESSON_KEY];
}

function serializeCloudState(state: IVocabGymCloudState): JsonRecord {
  return {
    settings: state.settings,
    today: state.today,
    history14: state.history14,
    streak: state.streak,
    weakQueue: state.weakQueue,
    practices: state.practices,
    wordReviews: state.wordReviews,
  };
}

async function fetchVocabGymCloudStateFromFirestore(
  userId: ID,
): Promise<IVocabGymCloudState | null> {
  const progressRef = getVocabGymProgressRef(userId);

  try {
    const cachedSnapshot = await getDocFromCache(progressRef);
    if (cachedSnapshot.exists()) {
      const rawState = extractRawCloudStateFromProgressDoc(
        cachedSnapshot.data(),
      );
      const normalized = rawState ? normalizeCloudState(rawState) : null;

      void withFirestoreTimeout(
        getDoc(progressRef),
        "refresh Vocab Gym progress",
      )
        .then((freshSnapshot) => {
          if (!freshSnapshot.exists()) {
            setCachedCloudState(userId, null);
            return;
          }

          const freshRawState = extractRawCloudStateFromProgressDoc(
            freshSnapshot.data(),
          );
          setCachedCloudState(
            userId,
            freshRawState ? normalizeCloudState(freshRawState) : null,
          );
        })
        .catch(() => {
          // Keep cache-first reads resilient on transient refresh failures.
        });

      return normalized;
    }
  } catch {
    // Cache can be unavailable on first load; continue with default source.
  }

  const snapshot = await withFirestoreTimeout(
    getDoc(progressRef),
    "load Vocab Gym progress",
  );

  if (!snapshot.exists()) {
    return null;
  }

  const rawState = extractRawCloudStateFromProgressDoc(snapshot.data());
  return rawState ? normalizeCloudState(rawState) : null;
}

function requestCloudStateRefresh(
  userId: ID,
): Promise<IVocabGymCloudState | null> {
  const inflight = cloudStateInflight.get(userId);
  if (inflight) {
    return inflight;
  }

  const request = fetchVocabGymCloudStateFromFirestore(userId)
    .then((state) => setCachedCloudState(userId, state))
    .finally(() => {
      cloudStateInflight.delete(userId);
    });

  cloudStateInflight.set(userId, request);
  return request;
}

export async function fetchVocabGymCloudState(
  userId: string,
): Promise<IVocabGymCloudState | null> {
  const normalizedUserId = normalizeString(userId, "");
  if (!normalizedUserId) {
    throw new Error("User is required.");
  }

  const cached = cloudStateCache.get(normalizedUserId);
  if (cached) {
    if (!isFresh(cached.updatedAt, CLOUD_STATE_CACHE_STALE_TIME_MS)) {
      void requestCloudStateRefresh(normalizedUserId).catch(() => {
        // Keep stale cache available while background refresh retries.
      });
    }

    return cached.data;
  }

  const localState = readLocalCloudState(normalizedUserId);
  if (localState) {
    setCachedCloudState(normalizedUserId, localState);
    void requestCloudStateRefresh(normalizedUserId).catch(() => {
      // Preserve local fallback if network refresh fails.
    });
    return localState;
  }

  try {
    return await requestCloudStateRefresh(normalizedUserId);
  } catch (error) {
    const fallbackLocalState = readLocalCloudState(normalizedUserId);
    if (fallbackLocalState) {
      setCachedCloudState(normalizedUserId, fallbackLocalState);
      return fallbackLocalState;
    }

    throw error;
  }
}

async function writeVocabGymCloudStatePatch(options: {
  userId: string;
  patch: Partial<IVocabGymCloudState>;
}): Promise<IVocabGymCloudState> {
  const normalizedUserId = normalizeString(options.userId, "");
  if (!normalizedUserId) {
    throw new Error("User is required.");
  }

  const progressRef = getVocabGymProgressRef(normalizedUserId);
  const cached = cloudStateCache.get(normalizedUserId);
  const currentState =
    cached?.data ?? (await requestCloudStateRefresh(normalizedUserId));
  const safeCurrentState = currentState ?? DEFAULT_VOCAB_GYM_STATE;

  const nextState = mergeState(safeCurrentState, options.patch);

  const writePayload: JsonRecord = {
    user: normalizedUserId,
    course: VOCAB_GYM_PROGRESS_ID,
    updatedAt: serverTimestamp(),
    lessons: {
      [VOCAB_GYM_LESSON_KEY]: serializeCloudState(nextState),
    },
  };

  if (!currentState) {
    writePayload.createdAt = serverTimestamp();
  }

  setCachedCloudState(normalizedUserId, nextState);

  const safeWritePayload = removeUndefinedFields(writePayload) as JsonRecord;
  const writePromise = setDoc(progressRef, safeWritePayload, { merge: true });
  void writePromise.catch((error: unknown) => {
    // Firestore queues offline writes. If a queued write later fails for a
    // permanent reason, discard its optimistic local snapshot when it is still
    // the newest state for this learner.
    if (
      !isTransientFirestoreWriteError(error) &&
      cloudStateCache.get(normalizedUserId)?.data === nextState
    ) {
      setCachedCloudState(normalizedUserId, safeCurrentState);
    }
  });

  try {
    await withFirestoreTimeout(writePromise, "save Vocab Gym progress");
  } catch (error) {
    if (!isTransientFirestoreWriteError(error)) {
      if (cloudStateCache.get(normalizedUserId)?.data === nextState) {
        setCachedCloudState(normalizedUserId, safeCurrentState);
      }
      throw error;
    }
    // Treat offline/timeouts as a local save. Firestore's persistent cache will
    // synchronize the queued write automatically when the connection returns.
  }

  return nextState;
}

/**
 * Serialize whole-document updates per learner. Rating actions can arrive in
 * quick succession; without this queue each write may merge against the same
 * stale snapshot and silently overwrite a newer rating or practice change.
 */
export function saveVocabGymCloudStatePatch(options: {
  userId: string;
  patch: Partial<IVocabGymCloudState>;
}): Promise<IVocabGymCloudState> {
  const userId = normalizeString(options.userId, "");
  if (!userId) {
    return Promise.reject(new Error("User is required."));
  }

  const previous = cloudStateSaveQueue.get(userId) ?? Promise.resolve(null);
  const queued = previous
    .catch(() => null)
    .then(() => writeVocabGymCloudStatePatch({ ...options, userId }));
  cloudStateSaveQueue.set(userId, queued);

  void queued
    .finally(() => {
      if (cloudStateSaveQueue.get(userId) === queued) {
        cloudStateSaveQueue.delete(userId);
      }
    })
    .catch(() => {
      // The caller receives the write error; avoid an unhandled cleanup promise.
    });

  return queued;
}

export function getVocabGymProgressDocumentId(): ID {
  return VOCAB_GYM_PROGRESS_ID;
}
