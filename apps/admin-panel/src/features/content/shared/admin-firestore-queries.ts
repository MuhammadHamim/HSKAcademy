import { useEffect, useMemo, useState } from "react";
import type {
  ExerciseSection,
  ExerciseType,
  FeedbackCategory,
  FeedbackStatus,
  IAdminExercise,
  ICourse,
  IGrammar,
  IFeedbackMessage,
  ILearnerFeedback,
  ILesson,
  IReading,
  IUser,
  IVocabulary,
  PaginationMeta,
} from "@repo/types";
import {
  EXERCISE_SECTIONS,
  EXERCISE_TYPES,
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
} from "@repo/types";
import {
  collection,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

type QueryOptions = {
  enabled?: boolean;
  staleTime?: number;
  gcTime?: number;
};

type AdminListParams = Record<string, string | number | boolean | undefined>;

type RealtimeListQueryResult<T> = {
  data: T[];
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  fromCache: boolean;
  hasPendingWrites: boolean;
  syncing: boolean;
};

type RealtimePagedQueryResult<T> = {
  data: { data: T[]; meta: PaginationMeta };
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  fromCache: boolean;
  hasPendingWrites: boolean;
  syncing: boolean;
};

type CacheSubscriber = (next: unknown[]) => void;

type RealtimeCollectionOptions<T> = {
  cacheKey: string;
  enabled: boolean;
  queryRef: Query<DocumentData> | null;
  mapSnapshot: (snapshot: QueryDocumentSnapshot<DocumentData>) => T | null;
  project?: (items: T[]) => T[];
};

const realtimeListCache = new Map<string, unknown[]>();
const hydratedRealtimeKeys = new Set<string>();
const cacheSubscribers = new Map<string, Set<CacheSubscriber>>();
const MAX_LISTENING_AUDIO_TRACKS = 5;

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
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

function normalizeBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeEmail(value: unknown): string {
  return normalizeString(value).toLowerCase();
}

function normalizeOptionalString(value: unknown): string | undefined {
  const normalized = normalizeString(value);
  return normalized ? normalized : undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of value) {
    const candidate = normalizeString(item);
    if (!candidate || seen.has(candidate)) {
      continue;
    }

    seen.add(candidate);
    normalized.push(candidate);

    if (normalized.length >= MAX_LISTENING_AUDIO_TRACKS) {
      break;
    }
  }

  return normalized;
}

function resolveListeningAudioUrls(data: {
  listeningAudioUrl?: unknown;
  listeningAudioUrls?: unknown;
}): string[] {
  const fromList = normalizeStringArray(data.listeningAudioUrls);
  if (fromList.length > 0) {
    return fromList;
  }

  const single = normalizeOptionalString(data.listeningAudioUrl);
  return single ? [single] : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toIsoString(value: unknown, fallbackIso: string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (isRecord(value) && typeof value.toDate === "function") {
    try {
      const converted = value.toDate();
      if (converted instanceof Date && Number.isFinite(converted.getTime())) {
        return converted.toISOString();
      }
    } catch {
      // Ignore malformed Timestamp-like values and use fallback.
    }
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (Number.isFinite(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return fallbackIso;
}

function normalizeError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  if (isRecord(error) && typeof error.message === "string") {
    const message = error.message.trim();
    if (message) {
      return new Error(message);
    }
  }

  return new Error("Unexpected Firestore error.");
}

function normalizeLimit(value: unknown, fallback = 500, max = 3000): number {
  const parsed = normalizeInteger(value, fallback);
  if (parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, max);
}

function normalizePage(value: unknown): number {
  const parsed = normalizeInteger(value, 1);
  return parsed > 0 ? parsed : 1;
}

function makeCacheKey(
  collectionName: string,
  filters: Record<string, string | number | boolean | undefined> = {},
): string {
  const serializedFilters = Object.entries(filters)
    .filter(([, value]) => value !== undefined && String(value).trim())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}:${String(value)}`);

  if (serializedFilters.length === 0) {
    return collectionName;
  }

  return `${collectionName}|${serializedFilters.join("|")}`;
}

function readCache<T>(cacheKey: string): T[] | undefined {
  const cached = realtimeListCache.get(cacheKey);
  return Array.isArray(cached) ? (cached as T[]) : undefined;
}

function publishCache<T>(cacheKey: string, next: T[]): void {
  const stableNext = [...next];
  realtimeListCache.set(cacheKey, stableNext as unknown[]);
  hydratedRealtimeKeys.add(cacheKey);

  const subscribers = cacheSubscribers.get(cacheKey);
  if (!subscribers) {
    return;
  }

  for (const subscriber of subscribers) {
    subscriber(stableNext as unknown[]);
  }
}

function subscribeToCache<T>(
  cacheKey: string,
  subscriber: (next: T[]) => void,
): () => void {
  const typedSubscriber = subscriber as unknown as CacheSubscriber;
  const existing = cacheSubscribers.get(cacheKey);

  if (existing) {
    existing.add(typedSubscriber);
  } else {
    cacheSubscribers.set(cacheKey, new Set([typedSubscriber]));
  }

  return () => {
    const current = cacheSubscribers.get(cacheKey);
    if (!current) {
      return;
    }

    current.delete(typedSubscriber);
    if (current.size === 0) {
      cacheSubscribers.delete(cacheKey);
    }
  };
}

function sortByOrder<T extends { order: number }>(left: T, right: T): number {
  return left.order - right.order;
}

function sortByCreatedAtDesc<T extends { createdAt?: string }>(
  left: T,
  right: T,
): number {
  const leftTime = Date.parse(left.createdAt ?? "");
  const rightTime = Date.parse(right.createdAt ?? "");

  if (Number.isFinite(leftTime) && Number.isFinite(rightTime)) {
    return rightTime - leftTime;
  }

  return 0;
}

function normalizeSort(value: unknown, fallback = "order"): string {
  const normalized = normalizeString(value);
  return normalized || fallback;
}

function normalizeStatus(value: unknown): "active" | "inactive" {
  return value === "inactive" ? "inactive" : "active";
}

function normalizeExerciseType(value: unknown): ExerciseType {
  const normalized = normalizeString(value);
  if ((EXERCISE_TYPES as readonly string[]).includes(normalized)) {
    return normalized as ExerciseType;
  }

  return "read-choose-options";
}

function normalizeExerciseSection(value: unknown): ExerciseSection {
  const normalized = normalizeString(value);
  if ((EXERCISE_SECTIONS as readonly string[]).includes(normalized)) {
    return normalized as ExerciseSection;
  }

  const lower = normalized.toLowerCase();
  if (lower === "listening") {
    return "Listening";
  }

  if (lower === "writing") {
    return "Writing";
  }

  return "Reading";
}

function normalizeFeedbackCategory(value: unknown): FeedbackCategory | null {
  const normalized = normalizeString(value).toLowerCase();
  if ((FEEDBACK_CATEGORIES as readonly string[]).includes(normalized)) {
    return normalized as FeedbackCategory;
  }

  return null;
}

function normalizeFeedbackStatus(value: unknown): FeedbackStatus {
  const normalized = normalizeString(value).toLowerCase();
  if ((FEEDBACK_STATUSES as readonly string[]).includes(normalized)) {
    return normalized as FeedbackStatus;
  }

  return "new";
}

function toPaginationMeta(
  total: number,
  page: number,
  limitValue: number,
): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limitValue));

  return {
    total,
    page,
    limit: limitValue,
    totalPages,
    hasMore: page < totalPages,
    paginationType: "offset",
  };
}

function paginate<T>(
  items: T[],
  params?: AdminListParams,
  defaultLimit = 100,
): { data: T[]; meta: PaginationMeta } {
  const page = normalizePage(params?.page);
  const limitValue = normalizeLimit(params?.limit, defaultLimit);
  const offset = (page - 1) * limitValue;

  return {
    data: items.slice(offset, offset + limitValue),
    meta: toPaginationMeta(items.length, page, limitValue),
  };
}

function useRealtimeCollection<T>(
  options: RealtimeCollectionOptions<T>,
): RealtimeListQueryResult<T> {
  const [data, setData] = useState<T[]>(
    () => readCache<T>(options.cacheKey) ?? [],
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!options.enabled || !options.queryRef) {
      return false;
    }

    if (readCache<T>(options.cacheKey)) {
      return false;
    }

    return !hydratedRealtimeKeys.has(options.cacheKey);
  });
  const [error, setError] = useState<Error | null>(null);
  const [fromCache, setFromCache] = useState(true);
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const cached = readCache<T>(options.cacheKey);
    if (cached) {
      setData(cached);
      setIsLoading(false);
      return;
    }

    if (!options.enabled) {
      setData([]);
      setIsLoading(false);
      return;
    }

    setData([]);
    setIsLoading(!hydratedRealtimeKeys.has(options.cacheKey));
  }, [options.cacheKey, options.enabled]);

  useEffect(() => {
    return subscribeToCache<T>(options.cacheKey, (next) => {
      setData(next);
    });
  }, [options.cacheKey]);

  useEffect(() => {
    if (!options.enabled || !options.queryRef) {
      setIsLoading(false);
      setError(null);
      setFromCache(true);
      setHasPendingWrites(false);
      setSyncing(false);
      return;
    }

    let cancelled = false;

    const unsubscribe = onSnapshot(
      options.queryRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (cancelled) {
          return;
        }

        const mapped = snapshot.docs
          .map(options.mapSnapshot)
          .filter((item): item is T => item !== null);

        const projected = options.project ? options.project(mapped) : mapped;

        publishCache(options.cacheKey, projected);
        setError(null);
        setIsLoading(false);
        setFromCache(snapshot.metadata.fromCache);
        setHasPendingWrites(snapshot.metadata.hasPendingWrites);
        setSyncing(
          snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites,
        );
      },
      (snapshotError) => {
        if (cancelled) {
          return;
        }

        setError(normalizeError(snapshotError));
        setIsLoading(false);
        setSyncing(false);
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [
    options.cacheKey,
    options.enabled,
    options.mapSnapshot,
    options.project,
    options.queryRef,
  ]);

  return {
    data,
    isLoading,
    isError: Boolean(error),
    error,
    fromCache,
    hasPendingWrites,
    syncing,
  };
}

function mapCourseSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ICourse {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();

  return {
    _id: snapshot.id,
    name: normalizeString(data.name),
    slug: normalizeString(data.slug),
    level: normalizeInteger(data.level, 1),
    version: data.version === "HSK3.0" ? "HSK3.0" : "HSK2.0",
    titleZh: normalizeString(data.titleZh),
    titleEn: normalizeString(data.titleEn),
    titlePinyin: normalizeString(data.titlePinyin),
    description: normalizeString(data.description),
    isPublished: normalizeBoolean(data.isPublished, false),
    order: normalizeInteger(data.order, 0),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapLessonSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ILesson {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();
  const listeningAudioUrls = resolveListeningAudioUrls({
    listeningAudioUrl: data.listeningAudioUrl,
    listeningAudioUrls: data.listeningAudioUrls,
  });
  const listeningAudioUrl = listeningAudioUrls[0];

  return {
    _id: snapshot.id,
    course: normalizeString(data.course),
    ...(Number.isInteger(data.hskLevel)
      ? { hskLevel: Number(data.hskLevel) }
      : {}),
    slug: normalizeString(data.slug),
    type: data.type === "workbook" ? "workbook" : "standard",
    titleZh: normalizeString(data.titleZh),
    titleEn: normalizeString(data.titleEn),
    titlePinyin: normalizeString(data.titlePinyin),
    ...(listeningAudioUrl ? { listeningAudioUrl } : {}),
    ...(listeningAudioUrls.length > 0 ? { listeningAudioUrls } : {}),
    order: normalizeInteger(data.order, 1),
    isPublished: normalizeBoolean(data.isPublished, false),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapVocabularySnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): IVocabulary {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();

  return {
    _id: snapshot.id,
    course: normalizeString(data.course),
    lesson: normalizeString(data.lesson),
    ...(normalizeOptionalString(data.reading)
      ? { reading: normalizeString(data.reading) }
      : {}),
    titleZh: normalizeString(data.titleZh),
    pinyin: normalizeString(data.pinyin),
    titleEn: normalizeString(data.titleEn),
    partsOfSpeech: normalizeString(data.partsOfSpeech),
    ...(normalizeOptionalString(data.audioUrl)
      ? { audioUrl: normalizeString(data.audioUrl) }
      : {}),
    order: normalizeInteger(data.order, 0),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapReadingSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): IReading {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();

  const content = Array.isArray(data.content)
    ? data.content
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry, index) => ({
          ...(normalizeOptionalString(entry._id)
            ? { _id: normalizeString(entry._id) }
            : {}),
          ...(normalizeOptionalString(entry.narrator)
            ? { narrator: normalizeString(entry.narrator) }
            : {}),
          textZh: normalizeString(entry.textZh),
          textEn: normalizeString(entry.textEn),
          textPinyin: normalizeString(entry.textPinyin),
          ...(normalizeOptionalString(entry.textAudio)
            ? { textAudio: normalizeString(entry.textAudio) }
            : {}),
          order: normalizeInteger(entry.order, index + 1),
        }))
    : [];

  return {
    _id: snapshot.id,
    course: normalizeString(data.course),
    lesson: normalizeString(data.lesson),
    titleZh: normalizeString(data.titleZh),
    titleEn: normalizeString(data.titleEn),
    titlePinyin: normalizeString(data.titlePinyin),
    ...(normalizeOptionalString(data.listeningUrl)
      ? { listeningUrl: normalizeString(data.listeningUrl) }
      : {}),
    order: normalizeInteger(data.order, 0),
    content,
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapGrammarSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): IGrammar {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();

  const examples = Array.isArray(data.examples)
    ? data.examples
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry, index) => ({
          textZh: normalizeString(entry.textZh),
          textEn: normalizeString(entry.textEn),
          textPinyin: normalizeString(entry.textPinyin),
          ...(normalizeOptionalString(entry.textAudio)
            ? { textAudio: normalizeString(entry.textAudio) }
            : {}),
          order: normalizeInteger(entry.order, index + 1),
        }))
    : [];

  return {
    _id: snapshot.id,
    course: normalizeString(data.course),
    lesson: normalizeString(data.lesson),
    ...(normalizeOptionalString(data.reading)
      ? { reading: normalizeString(data.reading) }
      : {}),
    title: normalizeString(data.title),
    order: normalizeInteger(data.order, 0),
    explanation: normalizeString(data.explanation),
    structure: normalizeString(data.structure),
    examples,
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapExerciseSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): IAdminExercise {
  const data = snapshot.data() as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  const title = isRecord(data.title) ? data.title : {};

  const titleZh = normalizeString(title.zh) || normalizeString(data.titleZh);
  const titleEn = normalizeString(title.en) || normalizeString(data.titleEn);

  return {
    ...(data as unknown as Omit<IAdminExercise, "_id">),
    _id: snapshot.id,
    course: normalizeString(data.course),
    lesson: normalizeString(data.lesson),
    type: normalizeExerciseType(data.type),
    section: normalizeExerciseSection(data.section),
    title: {
      zh: titleZh,
      en: titleEn,
    },
    order: normalizeInteger(data.order, 1),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapLearnerSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): IUser | null {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();
  const role = normalizeString(data.role);

  if (role && role !== "learner") {
    return null;
  }

  const email = normalizeEmail(data.email);
  const name = normalizeString(data.name);
  if (!email || !name) {
    return null;
  }

  return {
    _id: snapshot.id,
    email,
    name,
    role: "learner",
    status: normalizeStatus(data.status),
    managerStatus:
      data.managerStatus === "pending" ||
      data.managerStatus === "approved" ||
      data.managerStatus === "revoked"
        ? data.managerStatus
        : "none",
    ...(normalizeOptionalString(data.themePreference)
      ? {
          themePreference: normalizeString(
            data.themePreference,
          ) as IUser["themePreference"],
        }
      : {}),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapAdminSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): IUser | null {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();
  const email = normalizeEmail(data.email);
  const name = normalizeString(data.name);

  if (!email || !name) {
    return null;
  }

  return {
    _id: snapshot.id,
    email,
    name,
    role: "admin",
    status: normalizeStatus(data.status),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapFeedbackSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ILearnerFeedback | null {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();

  const category = normalizeFeedbackCategory(data.category);
  if (!category) {
    return null;
  }

  const user = normalizeString(data.user);
  const userName = normalizeString(data.userName);
  const userEmail = normalizeEmail(data.userEmail);
  const message = normalizeString(data.message);

  if (!user || !userName || !userEmail || !message) {
    return null;
  }

  const messages: IFeedbackMessage[] = Array.isArray(data.messages)
    ? data.messages.flatMap((entry: unknown) => {
        if (!entry || typeof entry !== "object") {
          return [];
        }

        const candidate = entry as Record<string, unknown>;
        const body = normalizeString(candidate.body);
        if (!body) {
          return [];
        }

        return [
          {
            id: normalizeString(candidate.id),
            author: candidate.author === "admin" ? "admin" : "learner",
            authorName: normalizeString(candidate.authorName) || "Learner",
            body,
            createdAt: toIsoString(candidate.createdAt, nowIso),
          },
        ];
      })
    : [];

  return {
    _id: snapshot.id,
    user,
    userName,
    userEmail,
    category,
    message,
    ...(normalizeOptionalString(data.sourcePath)
      ? { sourcePath: normalizeString(data.sourcePath) }
      : {}),
    status: normalizeFeedbackStatus(data.status),
    ...(normalizeOptionalString(data.adminNote)
      ? { adminNote: normalizeString(data.adminNote) }
      : {}),
    messages,
    ...(normalizeOptionalString(data.deletedAt)
      ? { deletedAt: normalizeString(data.deletedAt) }
      : {}),
    ...(data.deletedBy === "admin" || data.deletedBy === "learner"
      ? { deletedBy: data.deletedBy }
      : {}),
    ...(toIsoString(data.lastLearnerActivityAt, "")
      ? {
          lastLearnerActivityAt: toIsoString(
            data.lastLearnerActivityAt,
            nowIso,
          ),
        }
      : {}),
    ...(toIsoString(data.lastAdminActivityAt, "")
      ? { lastAdminActivityAt: toIsoString(data.lastAdminActivityAt, nowIso) }
      : {}),
    ...(toIsoString(data.learnerLastReadAt, "")
      ? { learnerLastReadAt: toIsoString(data.learnerLastReadAt, nowIso) }
      : {}),
    ...(toIsoString(data.adminLastReadAt, "")
      ? { adminLastReadAt: toIsoString(data.adminLastReadAt, nowIso) }
      : {}),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

export function useAdminCoursesFirestoreQuery(options?: QueryOptions) {
  const enabled = options?.enabled !== false;

  const cacheKey = useMemo(
    () => makeCacheKey("admin-courses", { enabled }),
    [enabled],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    return query(collection(firestoreDb, "courses"));
  }, [enabled]);

  const project = useMemo(
    () => (items: ICourse[]) => [...items].sort(sortByOrder),
    [],
  );

  return useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapCourseSnapshot,
    project,
  });
}

export function useAdminLessonsFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  const enabled = options?.enabled !== false;
  const course = normalizeString(params?.course);
  const type = normalizeString(params?.type);
  const search = normalizeString(params?.search).toLowerCase();
  const sort = normalizeSort(params?.sort, "order");
  const limitValue = normalizeLimit(params?.limit, 300);

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-lessons", {
        enabled,
        course,
        type,
        search,
        sort,
        limit: limitValue,
      }),
    [course, enabled, limitValue, search, sort, type],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    if (course) {
      return query(
        collection(firestoreDb, "lessons"),
        where("course", "==", course),
      );
    }

    return query(collection(firestoreDb, "lessons"));
  }, [course, enabled]);

  const project = useMemo(
    () => (items: ILesson[]) => {
      const filtered = items.filter((item) => {
        if (course && normalizeString(item.course) !== course) {
          return false;
        }

        if (type && item.type !== type) {
          return false;
        }

        if (!search) {
          return true;
        }

        const haystack = [
          item.slug,
          item.titleEn,
          item.titleZh,
          item.titlePinyin,
        ]
          .join("\n")
          .toLowerCase();

        return haystack.includes(search);
      });

      filtered.sort((left, right) => {
        if (sort === "-order") {
          return right.order - left.order;
        }

        return left.order - right.order;
      });

      return filtered.slice(0, limitValue);
    },
    [course, limitValue, search, sort, type],
  );

  return useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapLessonSnapshot,
    project,
  });
}

export function useAdminReadingsFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  const enabled = options?.enabled !== false;
  const course = normalizeString(params?.course);
  const lesson = normalizeString(params?.lesson);
  const search = normalizeString(params?.search).toLowerCase();
  const sort = normalizeSort(params?.sort, "order");
  const limitValue = normalizeLimit(params?.limit, 500);

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-readings", {
        enabled,
        course,
        lesson,
        search,
        sort,
        limit: limitValue,
      }),
    [course, enabled, lesson, limitValue, search, sort],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    if (lesson) {
      return query(
        collection(firestoreDb, "readings"),
        where("lesson", "==", lesson),
      );
    }

    if (course) {
      return query(
        collection(firestoreDb, "readings"),
        where("course", "==", course),
      );
    }

    return query(collection(firestoreDb, "readings"));
  }, [course, enabled, lesson]);

  const project = useMemo(
    () => (items: IReading[]) => {
      const filtered = items.filter((item) => {
        if (course && item.course !== course) {
          return false;
        }

        if (lesson && item.lesson !== lesson) {
          return false;
        }

        if (!search) {
          return true;
        }

        const haystack = [item.titleEn, item.titleZh, item.titlePinyin]
          .join("\n")
          .toLowerCase();

        return haystack.includes(search);
      });

      filtered.sort((left, right) => {
        if (sort === "-order") {
          return right.order - left.order;
        }

        return left.order - right.order;
      });

      return filtered.slice(0, limitValue);
    },
    [course, lesson, limitValue, search, sort],
  );

  return useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapReadingSnapshot,
    project,
  });
}

export function useAdminVocabularyFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  const enabled = options?.enabled !== false;
  const course = normalizeString(params?.course);
  const lesson = normalizeString(params?.lesson);
  const search = normalizeString(params?.search).toLowerCase();
  const sort = normalizeSort(params?.sort, "order");
  const limitValue = normalizeLimit(params?.limit, 500);

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-vocabulary", {
        enabled,
        course,
        lesson,
        search,
        sort,
        limit: limitValue,
      }),
    [course, enabled, lesson, limitValue, search, sort],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    if (lesson) {
      return query(
        collection(firestoreDb, "vocabularies"),
        where("lesson", "==", lesson),
      );
    }

    if (course) {
      return query(
        collection(firestoreDb, "vocabularies"),
        where("course", "==", course),
      );
    }

    return query(collection(firestoreDb, "vocabularies"));
  }, [course, enabled, lesson]);

  const project = useMemo(
    () => (items: IVocabulary[]) => {
      const filtered = items.filter((item) => {
        if (course && item.course !== course) {
          return false;
        }

        if (lesson && item.lesson !== lesson) {
          return false;
        }

        if (!search) {
          return true;
        }

        const haystack = [
          item.titleEn,
          item.titleZh,
          item.pinyin,
          item.partsOfSpeech,
          String(item.order),
        ]
          .join("\n")
          .toLowerCase();

        return haystack.includes(search);
      });

      filtered.sort((left, right) => {
        if (sort === "-order") {
          return right.order - left.order;
        }

        return left.order - right.order;
      });

      return filtered.slice(0, limitValue);
    },
    [course, lesson, limitValue, search, sort],
  );

  return useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapVocabularySnapshot,
    project,
  });
}

export function useAdminGrammarFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  const enabled = options?.enabled !== false;
  const course = normalizeString(params?.course);
  const lesson = normalizeString(params?.lesson);
  const search = normalizeString(params?.search).toLowerCase();
  const sort = normalizeSort(params?.sort, "order");
  const limitValue = normalizeLimit(params?.limit, 500);

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-grammar", {
        enabled,
        course,
        lesson,
        search,
        sort,
        limit: limitValue,
      }),
    [course, enabled, lesson, limitValue, search, sort],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    if (lesson) {
      return query(
        collection(firestoreDb, "grammar"),
        where("lesson", "==", lesson),
      );
    }

    if (course) {
      return query(
        collection(firestoreDb, "grammar"),
        where("course", "==", course),
      );
    }

    return query(collection(firestoreDb, "grammar"));
  }, [course, enabled, lesson]);

  const project = useMemo(
    () => (items: IGrammar[]) => {
      const filtered = items.filter((item) => {
        if (course && item.course !== course) {
          return false;
        }

        if (lesson && item.lesson !== lesson) {
          return false;
        }

        if (!search) {
          return true;
        }

        const haystack = [
          item.title,
          item.structure,
          item.explanation,
          String(item.order),
        ]
          .join("\n")
          .toLowerCase();

        return haystack.includes(search);
      });

      filtered.sort((left, right) => {
        if (sort === "-order") {
          return right.order - left.order;
        }

        return left.order - right.order;
      });

      return filtered.slice(0, limitValue);
    },
    [course, lesson, limitValue, search, sort],
  );

  return useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapGrammarSnapshot,
    project,
  });
}

export function useAdminExercisesFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
) {
  const enabled = options?.enabled !== false;
  const course = normalizeString(params?.course);
  const lesson = normalizeString(params?.lesson);
  const search = normalizeString(params?.search).toLowerCase();
  const sort = normalizeSort(params?.sort, "order");
  const limitValue = normalizeLimit(params?.limit, 500);

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-exercises", {
        enabled,
        course,
        lesson,
        search,
        sort,
        limit: limitValue,
      }),
    [course, enabled, lesson, limitValue, search, sort],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    if (lesson) {
      return query(
        collection(firestoreDb, "exercises"),
        where("lesson", "==", lesson),
      );
    }

    if (course) {
      return query(
        collection(firestoreDb, "exercises"),
        where("course", "==", course),
      );
    }

    return query(collection(firestoreDb, "exercises"));
  }, [course, enabled, lesson]);

  const project = useMemo(
    () => (items: IAdminExercise[]) => {
      const filtered = items.filter((item) => {
        if (course && item.course !== course) {
          return false;
        }

        if (lesson && item.lesson !== lesson) {
          return false;
        }

        if (!search) {
          return true;
        }

        const haystack = [
          item.type,
          item.section,
          item.title?.en ?? "",
          item.title?.zh ?? "",
          String(item.order),
        ]
          .join("\n")
          .toLowerCase();

        return haystack.includes(search);
      });

      filtered.sort((left, right) => {
        if (sort === "-order") {
          return right.order - left.order;
        }

        return left.order - right.order;
      });

      return filtered.slice(0, limitValue);
    },
    [course, lesson, limitValue, search, sort],
  );

  return useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapExerciseSnapshot,
    project,
  });
}

export function useAdminLearnersFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
): RealtimePagedQueryResult<IUser> {
  const enabled = options?.enabled !== false;
  const search = normalizeString(params?.search).toLowerCase();
  const statusFilter = normalizeString(params?.status);
  const sort = normalizeSort(params?.sort, "-createdAt");

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-users-learners", {
        enabled,
        search,
        statusFilter,
        sort,
      }),
    [enabled, search, sort, statusFilter],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    return query(collection(firestoreDb, "users"));
  }, [enabled]);

  const project = useMemo(
    () => (items: IUser[]) => {
      const filtered = items.filter((item) => {
        if (statusFilter && item.status !== statusFilter) {
          return false;
        }

        if (!search) {
          return true;
        }

        return `${item.name}\n${item.email}`.toLowerCase().includes(search);
      });

      filtered.sort((left, right) => {
        if (sort === "createdAt") {
          return (
            Date.parse(left.createdAt ?? "") - Date.parse(right.createdAt ?? "")
          );
        }

        if (sort === "-createdAt") {
          return sortByCreatedAtDesc(left, right);
        }

        return left.name.localeCompare(right.name);
      });

      return filtered;
    },
    [search, sort, statusFilter],
  );

  const result = useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapLearnerSnapshot,
    project,
  });

  const pagedData = useMemo(
    () => paginate(result.data, params, 100),
    [params, result.data],
  );

  return {
    ...result,
    data: pagedData,
  };
}

export function useAdminProfilesFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
): RealtimePagedQueryResult<IUser> {
  const enabled = options?.enabled !== false;
  const search = normalizeString(params?.search).toLowerCase();
  const statusFilter = normalizeString(params?.status);

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-profiles", {
        enabled,
        search,
        statusFilter,
      }),
    [enabled, search, statusFilter],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    return query(collection(firestoreDb, "admins"));
  }, [enabled]);

  const project = useMemo(
    () => (items: IUser[]) => {
      const filtered = items.filter((item) => {
        if (statusFilter && item.status !== statusFilter) {
          return false;
        }

        if (!search) {
          return true;
        }

        return `${item.name}\n${item.email}\n${item._id}`
          .toLowerCase()
          .includes(search);
      });

      filtered.sort(sortByCreatedAtDesc);
      return filtered;
    },
    [search, statusFilter],
  );

  const result = useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapAdminSnapshot,
    project,
  });

  const pagedData = useMemo(
    () => paginate(result.data, params, 100),
    [params, result.data],
  );

  return {
    ...result,
    data: pagedData,
  };
}

export function useAdminFeedbackFirestoreQuery(
  params?: AdminListParams,
  options?: QueryOptions,
): RealtimePagedQueryResult<ILearnerFeedback> {
  const enabled = options?.enabled !== false;
  const search = normalizeString(params?.search).toLowerCase();
  const category = normalizeFeedbackCategory(params?.category);
  const statusFilter = normalizeString(params?.status);

  const cacheKey = useMemo(
    () =>
      makeCacheKey("admin-feedback", {
        enabled,
        search,
        category: category ?? "",
        statusFilter,
      }),
    [category, enabled, search, statusFilter],
  );

  const queryRef = useMemo(() => {
    if (!enabled) {
      return null;
    }

    if (category) {
      return query(
        collection(firestoreDb, "feedback"),
        where("category", "==", category),
      );
    }

    return query(collection(firestoreDb, "feedback"));
  }, [category, enabled]);

  const project = useMemo(
    () => (items: ILearnerFeedback[]) => {
      const filtered = items.filter((item) => {
        if (category && item.category !== category) {
          return false;
        }

        if (statusFilter && item.status !== statusFilter) {
          return false;
        }

        if (!search) {
          return true;
        }

        const haystack = [
          item.message,
          item.userName,
          item.userEmail,
          item.sourcePath ?? "",
        ]
          .join("\n")
          .toLowerCase();

        return haystack.includes(search);
      });

      filtered.sort(sortByCreatedAtDesc);
      return filtered;
    },
    [category, search, statusFilter],
  );

  const result = useRealtimeCollection({
    cacheKey,
    enabled,
    queryRef,
    mapSnapshot: mapFeedbackSnapshot,
    project,
  });

  const pagedData = useMemo(
    () => paginate(result.data, params, 100),
    [params, result.data],
  );

  return {
    ...result,
    data: pagedData,
  };
}
