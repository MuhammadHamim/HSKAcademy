import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ICourse,
  IGrammar,
  ILesson,
  IReading,
  IUserProgress,
  IVocabulary,
} from "@repo/types";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";
import { useAuth } from "@/hooks/useAuth";

type FirestoreRealtimeResult<T> = {
  data: T[];
  loading: boolean;
  error: Error | null;
  fromCache: boolean;
  hasPendingWrites: boolean;
  syncing: boolean;
};

type FirestoreErrorLike = {
  code?: unknown;
  message?: unknown;
};

type CacheSubscriber = (next: unknown[]) => void;

type RealtimeCollectionOptions<T> = {
  cacheKey: string;
  queryRef: Query<DocumentData> | null;
  mapSnapshot: (snapshot: QueryDocumentSnapshot<DocumentData>) => T;
  sortComparer?: (left: T, right: T) => number;
};

export interface UserProgressRealtimeRecord extends IUserProgress {
  createdAt?: string;
  lessons?: Record<string, unknown>;
}

export type AddVocabularyInput = Omit<
  IVocabulary,
  "_id" | "createdAt" | "updatedAt"
> & {
  _id?: string;
};

export type UpdateUserProgressInput = {
  userId: string;
  courseId: string;
  patch: Partial<
    Pick<
      UserProgressRealtimeRecord,
      "lastVisitedLesson" | "completedTabs" | "exerciseAttempts" | "lessons"
    >
  >;
};

const realtimeListCache = new Map<string, unknown[]>();
const hydratedRealtimeKeys = new Set<string>();
const cacheSubscribers = new Map<string, Set<CacheSubscriber>>();
const MAX_LISTENING_AUDIO_TRACKS = 5;

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeOptionalString(value: unknown): string | undefined {
  const normalized = normalizeString(value, "");
  return normalized || undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const deduped = new Set<string>();
  const normalized: string[] = [];

  for (const item of value) {
    const candidate = normalizeOptionalString(item);
    if (!candidate || deduped.has(candidate)) {
      continue;
    }

    deduped.add(candidate);
    normalized.push(candidate);

    if (normalized.length >= MAX_LISTENING_AUDIO_TRACKS) {
      break;
    }
  }

  return normalized;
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

function normalizeBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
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
      // Ignore malformed Timestamp-like shapes and fallback.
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

  if (isRecord(error)) {
    const message = (error as FirestoreErrorLike).message;
    if (typeof message === "string" && message.trim()) {
      return new Error(message);
    }
  }

  return new Error("Unexpected Firestore error.");
}

function makeCacheKey(
  collectionName: string,
  filters: Record<string, string | undefined> = {},
): string {
  const serializedFilters = Object.entries(filters)
    .filter(([, value]) => typeof value === "string" && value.trim())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}:${value}`);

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

function sortByOrder(
  left: { order: number },
  right: { order: number },
): number {
  return left.order - right.order;
}

function sortProgressByUpdatedAt(
  left: UserProgressRealtimeRecord,
  right: UserProgressRealtimeRecord,
): number {
  const leftTime = Date.parse(left.updatedAt ?? "");
  const rightTime = Date.parse(right.updatedAt ?? "");

  if (!Number.isFinite(leftTime) || !Number.isFinite(rightTime)) {
    return 0;
  }

  return rightTime - leftTime;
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
    level: normalizeNumber(data.level, 1),
    version: data.version === "HSK3.0" ? "HSK3.0" : "HSK2.0",
    titleZh: normalizeString(data.titleZh),
    titleEn: normalizeString(data.titleEn),
    titlePinyin: normalizeString(data.titlePinyin),
    description: normalizeString(data.description),
    isPublished: normalizeBoolean(data.isPublished, true),
    order: normalizeNumber(data.order, 0),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapLessonSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ILesson {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();
  const listeningAudioUrls = normalizeStringArray(data.listeningAudioUrls);
  const listeningAudioUrl =
    listeningAudioUrls[0] ?? normalizeOptionalString(data.listeningAudioUrl);

  return {
    _id: snapshot.id,
    course: normalizeString(data.course),
    slug: normalizeString(data.slug),
    type: data.type === "workbook" ? "workbook" : "standard",
    titleZh: normalizeString(data.titleZh),
    titleEn: normalizeString(data.titleEn),
    titlePinyin: normalizeString(data.titlePinyin),
    ...(listeningAudioUrl ? { listeningAudioUrl } : {}),
    ...(listeningAudioUrls.length > 0 ? { listeningAudioUrls } : {}),
    order: normalizeNumber(data.order, 0),
    isPublished: normalizeBoolean(data.isPublished, true),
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
    order: normalizeNumber(data.order, 0),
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
        .map((entry, index) => {
          return {
            textZh: normalizeString(entry.textZh),
            textEn: normalizeString(entry.textEn),
            textPinyin: normalizeString(entry.textPinyin),
            ...(normalizeOptionalString(entry.textAudio)
              ? { textAudio: normalizeString(entry.textAudio) }
              : {}),
            order: normalizeNumber(entry.order, index + 1),
          };
        })
    : [];

  return {
    _id: snapshot.id,
    course: normalizeString(data.course),
    lesson: normalizeString(data.lesson),
    ...(normalizeOptionalString(data.reading)
      ? { reading: normalizeString(data.reading) }
      : {}),
    title: normalizeString(data.title),
    order: normalizeNumber(data.order, 0),
    explanation: normalizeString(data.explanation),
    structure: normalizeString(data.structure),
    examples,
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
        .map((entry, index) => {
          return {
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
            order: normalizeNumber(entry.order, index + 1),
          };
        })
    : [];

  const listeningAudioMeta = isRecord(data.listeningAudioMeta)
    ? {
        ...(normalizeOptionalString(data.listeningAudioMeta.sourceFileName)
          ? {
              sourceFileName: normalizeString(
                data.listeningAudioMeta.sourceFileName,
              ),
            }
          : {}),
        ...(normalizeOptionalString(data.listeningAudioMeta.source)
          ? { source: normalizeString(data.listeningAudioMeta.source) }
          : {}),
        ...(normalizeOptionalString(data.listeningAudioMeta.purpose)
          ? { purpose: normalizeString(data.listeningAudioMeta.purpose) }
          : {}),
        ...(normalizeOptionalString(data.listeningAudioMeta.uploadScopeKey)
          ? {
              uploadScopeKey: normalizeString(
                data.listeningAudioMeta.uploadScopeKey,
              ),
            }
          : {}),
        ...(normalizeOptionalString(data.listeningAudioMeta.courseId)
          ? { courseId: normalizeString(data.listeningAudioMeta.courseId) }
          : {}),
        ...(normalizeOptionalString(data.listeningAudioMeta.cloudinaryPublicId)
          ? {
              cloudinaryPublicId: normalizeString(
                data.listeningAudioMeta.cloudinaryPublicId,
              ),
            }
          : {}),
        ...(normalizeOptionalString(data.listeningAudioMeta.assignedAt)
          ? { assignedAt: normalizeString(data.listeningAudioMeta.assignedAt) }
          : {}),
        ...(typeof data.listeningAudioMeta.lessonOrder === "number"
          ? { lessonOrder: data.listeningAudioMeta.lessonOrder }
          : {}),
        ...(typeof data.listeningAudioMeta.readingOrder === "number"
          ? { readingOrder: data.listeningAudioMeta.readingOrder }
          : {}),
      }
    : undefined;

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
    ...(listeningAudioMeta ? { listeningAudioMeta } : {}),
    order: normalizeNumber(data.order, 0),
    content,
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: toIsoString(data.updatedAt, nowIso),
  };
}

function mapUserProgressSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): UserProgressRealtimeRecord {
  const data = snapshot.data();
  const nowIso = new Date().toISOString();

  const completedTabs = Array.isArray(data.completedTabs)
    ? data.completedTabs
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry) => {
          return {
            lesson: normalizeString(entry.lesson),
            tab: normalizeString(entry.tab),
          };
        })
        .filter((entry) => Boolean(entry.lesson && entry.tab))
    : [];

  const exerciseAttempts = Array.isArray(data.exerciseAttempts)
    ? data.exerciseAttempts
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry) => {
          return {
            lesson: normalizeString(entry.lesson),
            exercise: normalizeString(entry.exercise),
            section: normalizeString(entry.section),
            attempts: normalizeNumber(entry.attempts, 0),
            correctAttempts: normalizeNumber(entry.correctAttempts, 0),
            lastResult: normalizeBoolean(entry.lastResult, false),
            lastSubmittedAt: toIsoString(entry.lastSubmittedAt, nowIso),
          };
        })
        .filter((entry) => Boolean(entry.lesson && entry.exercise))
    : [];

  return {
    _id: snapshot.id,
    user: normalizeString(data.user),
    course: normalizeString(data.course) || snapshot.id,
    ...(normalizeOptionalString(data.lastVisitedLesson)
      ? { lastVisitedLesson: normalizeString(data.lastVisitedLesson) }
      : {}),
    completedTabs,
    exerciseAttempts,
    updatedAt: toIsoString(data.updatedAt, nowIso),
    ...(isRecord(data.lessons) ? { lessons: data.lessons } : {}),
    ...(data.createdAt
      ? { createdAt: toIsoString(data.createdAt, nowIso) }
      : {}),
  };
}

function useRealtimeCollection<T>(
  options: RealtimeCollectionOptions<T>,
): FirestoreRealtimeResult<T> {
  const [data, setData] = useState<T[]>(
    () => readCache<T>(options.cacheKey) ?? [],
  );
  const [loading, setLoading] = useState<boolean>(() => {
    if (!options.queryRef) {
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
      setLoading(false);
      return;
    }

    setData([]);
    setLoading(
      Boolean(options.queryRef) && !hydratedRealtimeKeys.has(options.cacheKey),
    );
  }, [options.cacheKey, options.queryRef]);

  useEffect(() => {
    return subscribeToCache<T>(options.cacheKey, (next) => {
      setData(next);
    });
  }, [options.cacheKey]);

  useEffect(() => {
    if (!options.queryRef) {
      setLoading(false);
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

        const mapped = snapshot.docs.map(options.mapSnapshot);
        const next = options.sortComparer
          ? [...mapped].sort(options.sortComparer)
          : mapped;

        publishCache(options.cacheKey, next);
        setError(null);
        setLoading(false);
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
        setLoading(false);
        setSyncing(false);
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [
    options.cacheKey,
    options.mapSnapshot,
    options.queryRef,
    options.sortComparer,
  ]);

  return {
    data,
    loading,
    error,
    fromCache,
    hasPendingWrites,
    syncing,
  };
}

export function useCourses(): FirestoreRealtimeResult<ICourse> {
  const cacheKey = useMemo(
    () => makeCacheKey("courses", { published: "true" }),
    [],
  );

  const queryRef = useMemo(
    () =>
      query(
        collection(firestoreDb, "courses"),
        where("isPublished", "==", true),
        orderBy("order", "asc"),
      ),
    [],
  );

  return useRealtimeCollection({
    cacheKey,
    queryRef,
    mapSnapshot: mapCourseSnapshot,
    sortComparer: sortByOrder,
  });
}

export function useLessons(courseId: string): FirestoreRealtimeResult<ILesson> {
  const normalizedCourseId = normalizeString(courseId);
  const cacheKey = useMemo(
    () => makeCacheKey("lessons", { courseId: normalizedCourseId }),
    [normalizedCourseId],
  );

  const queryRef = useMemo(() => {
    if (!normalizedCourseId) {
      return null;
    }

    return query(
      collection(firestoreDb, "lessons"),
      where("course", "==", normalizedCourseId),
      where("isPublished", "==", true),
      orderBy("order", "asc"),
    );
  }, [normalizedCourseId]);

  return useRealtimeCollection({
    cacheKey,
    queryRef,
    mapSnapshot: mapLessonSnapshot,
    sortComparer: sortByOrder,
  });
}

export function useVocabularies(
  lessonId: string,
): FirestoreRealtimeResult<IVocabulary> {
  const normalizedLessonId = normalizeString(lessonId);
  const cacheKey = useMemo(
    () => makeCacheKey("vocabularies", { lessonId: normalizedLessonId }),
    [normalizedLessonId],
  );

  const queryRef = useMemo(() => {
    if (!normalizedLessonId) {
      return null;
    }

    return query(
      collection(firestoreDb, "vocabularies"),
      where("lesson", "==", normalizedLessonId),
      orderBy("order", "asc"),
    );
  }, [normalizedLessonId]);

  return useRealtimeCollection({
    cacheKey,
    queryRef,
    mapSnapshot: mapVocabularySnapshot,
    sortComparer: sortByOrder,
  });
}

export function useGrammar(
  lessonId?: string,
): FirestoreRealtimeResult<IGrammar> {
  const normalizedLessonId = normalizeString(lessonId);
  const cacheKey = useMemo(
    () => makeCacheKey("grammar", { lessonId: normalizedLessonId || "all" }),
    [normalizedLessonId],
  );

  const queryRef = useMemo(() => {
    if (normalizedLessonId) {
      return query(
        collection(firestoreDb, "grammar"),
        where("lesson", "==", normalizedLessonId),
        orderBy("order", "asc"),
      );
    }

    return query(collection(firestoreDb, "grammar"), orderBy("order", "asc"));
  }, [normalizedLessonId]);

  return useRealtimeCollection({
    cacheKey,
    queryRef,
    mapSnapshot: mapGrammarSnapshot,
    sortComparer: sortByOrder,
  });
}

export function useReadings(
  lessonId?: string,
): FirestoreRealtimeResult<IReading> {
  const normalizedLessonId = normalizeString(lessonId);
  const cacheKey = useMemo(
    () => makeCacheKey("readings", { lessonId: normalizedLessonId || "all" }),
    [normalizedLessonId],
  );

  const queryRef = useMemo(() => {
    if (normalizedLessonId) {
      return query(
        collection(firestoreDb, "readings"),
        where("lesson", "==", normalizedLessonId),
        orderBy("order", "asc"),
      );
    }

    return query(collection(firestoreDb, "readings"), orderBy("order", "asc"));
  }, [normalizedLessonId]);

  return useRealtimeCollection({
    cacheKey,
    queryRef,
    mapSnapshot: mapReadingSnapshot,
    sortComparer: sortByOrder,
  });
}

export function useUserProgress(
  userId: string,
): FirestoreRealtimeResult<UserProgressRealtimeRecord> {
  const normalizedUserId = normalizeString(userId);
  const cacheKey = useMemo(
    () => makeCacheKey("user-progress", { userId: normalizedUserId }),
    [normalizedUserId],
  );

  const queryRef = useMemo(() => {
    if (!normalizedUserId) {
      return null;
    }

    return query(
      collection(firestoreDb, "users", normalizedUserId, "progress"),
    );
  }, [normalizedUserId]);

  return useRealtimeCollection({
    cacheKey,
    queryRef,
    mapSnapshot: mapUserProgressSnapshot,
    sortComparer: sortProgressByUpdatedAt,
  });
}

export function useAddVocabulary(): {
  addVocabulary: (payload: AddVocabularyInput) => Promise<string>;
  isSaving: boolean;
  error: Error | null;
} {
  const { isAdmin } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const addVocabulary = useCallback(
    async (payload: AddVocabularyInput): Promise<string> => {
      if (!isAdmin) {
        throw new Error("Admin role is required to add vocabulary.");
      }

      const normalizedLessonId = normalizeString(payload.lesson);
      if (!normalizedLessonId) {
        throw new Error("lesson is required.");
      }

      const vocabularyId = normalizeString(payload._id);
      const vocabularyRef = vocabularyId
        ? doc(firestoreDb, "vocabularies", vocabularyId)
        : doc(collection(firestoreDb, "vocabularies"));

      const nowIso = new Date().toISOString();
      const cacheKey = makeCacheKey("vocabularies", {
        lessonId: normalizedLessonId,
      });
      const previousCache = readCache<IVocabulary>(cacheKey) ?? [];

      const optimisticVocabulary: IVocabulary = {
        _id: vocabularyRef.id,
        course: normalizeString(payload.course),
        lesson: normalizedLessonId,
        ...(normalizeOptionalString(payload.reading)
          ? { reading: normalizeString(payload.reading) }
          : {}),
        titleZh: normalizeString(payload.titleZh),
        pinyin: normalizeString(payload.pinyin),
        titleEn: normalizeString(payload.titleEn),
        partsOfSpeech: normalizeString(payload.partsOfSpeech),
        ...(normalizeOptionalString(payload.audioUrl)
          ? { audioUrl: normalizeString(payload.audioUrl) }
          : {}),
        order: normalizeNumber(payload.order, previousCache.length + 1),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextCache = [
        ...previousCache.filter((entry) => entry._id !== vocabularyRef.id),
        optimisticVocabulary,
      ].sort(sortByOrder);

      setError(null);
      setIsSaving(true);
      publishCache(cacheKey, nextCache);

      try {
        await setDoc(vocabularyRef, {
          course: optimisticVocabulary.course,
          lesson: optimisticVocabulary.lesson,
          ...(optimisticVocabulary.reading
            ? { reading: optimisticVocabulary.reading }
            : {}),
          titleZh: optimisticVocabulary.titleZh,
          pinyin: optimisticVocabulary.pinyin,
          titleEn: optimisticVocabulary.titleEn,
          partsOfSpeech: optimisticVocabulary.partsOfSpeech,
          ...(optimisticVocabulary.audioUrl
            ? { audioUrl: optimisticVocabulary.audioUrl }
            : {}),
          order: optimisticVocabulary.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return vocabularyRef.id;
      } catch (writeError) {
        publishCache(cacheKey, previousCache);
        const normalizedError = normalizeError(writeError);
        setError(normalizedError);
        throw normalizedError;
      } finally {
        setIsSaving(false);
      }
    },
    [isAdmin],
  );

  return {
    addVocabulary,
    isSaving,
    error,
  };
}

export function useUpdateUserProgress(): {
  updateUserProgress: (
    input: UpdateUserProgressInput,
  ) => Promise<UserProgressRealtimeRecord>;
  isSaving: boolean;
  error: Error | null;
} {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const updateUserProgress = useCallback(
    async (
      input: UpdateUserProgressInput,
    ): Promise<UserProgressRealtimeRecord> => {
      const normalizedUserId = normalizeString(input.userId);
      const normalizedCourseId = normalizeString(input.courseId);

      if (!normalizedUserId) {
        throw new Error("userId is required.");
      }

      if (!normalizedCourseId) {
        throw new Error("courseId is required.");
      }

      const cacheKey = makeCacheKey("user-progress", {
        userId: normalizedUserId,
      });
      const previousCache =
        readCache<UserProgressRealtimeRecord>(cacheKey) ?? [];

      const existingRecord = previousCache.find(
        (entry) => entry._id === normalizedCourseId,
      );
      const nowIso = new Date().toISOString();

      const optimisticRecord: UserProgressRealtimeRecord = {
        _id: normalizedCourseId,
        user: normalizedUserId,
        course: normalizedCourseId,
        lastVisitedLesson:
          input.patch.lastVisitedLesson ?? existingRecord?.lastVisitedLesson,
        completedTabs:
          input.patch.completedTabs ?? existingRecord?.completedTabs ?? [],
        exerciseAttempts:
          input.patch.exerciseAttempts ??
          existingRecord?.exerciseAttempts ??
          [],
        ...((input.patch.lessons ?? existingRecord?.lessons)
          ? {
              lessons:
                input.patch.lessons ??
                (existingRecord?.lessons as Record<string, unknown>),
            }
          : {}),
        updatedAt: nowIso,
        ...(existingRecord?.createdAt
          ? { createdAt: existingRecord.createdAt }
          : {}),
      };

      const nextCache = [
        ...previousCache.filter((entry) => entry._id !== normalizedCourseId),
        optimisticRecord,
      ].sort(sortProgressByUpdatedAt);

      publishCache(cacheKey, nextCache);
      setError(null);
      setIsSaving(true);

      try {
        const progressRef = doc(
          firestoreDb,
          "users",
          normalizedUserId,
          "progress",
          normalizedCourseId,
        );

        const writePayload: Record<string, unknown> = {
          user: normalizedUserId,
          course: normalizedCourseId,
          updatedAt: serverTimestamp(),
        };

        if (!existingRecord) {
          writePayload.createdAt = serverTimestamp();
        }

        if (typeof input.patch.lastVisitedLesson === "string") {
          const normalizedLessonId = normalizeString(
            input.patch.lastVisitedLesson,
          );
          if (normalizedLessonId) {
            writePayload.lastVisitedLesson = normalizedLessonId;
          }
        }

        if (Array.isArray(input.patch.completedTabs)) {
          writePayload.completedTabs = input.patch.completedTabs;
        }

        if (Array.isArray(input.patch.exerciseAttempts)) {
          writePayload.exerciseAttempts = input.patch.exerciseAttempts;
        }

        if (isRecord(input.patch.lessons)) {
          writePayload.lessons = input.patch.lessons;
        }

        await setDoc(progressRef, writePayload, { merge: true });

        return optimisticRecord;
      } catch (writeError) {
        publishCache(cacheKey, previousCache);
        const normalizedError = normalizeError(writeError);
        setError(normalizedError);
        throw normalizedError;
      } finally {
        setIsSaving(false);
      }
    },
    [],
  );

  return {
    updateUserProgress,
    isSaving,
    error,
  };
}
