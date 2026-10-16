import type { ID, ILesson, IVocabulary, VocabGymOrderMode } from "@repo/types";
import {
  collection,
  documentId,
  getDocs,
  getDocsFromCache,
  query,
  where,
  type DocumentData,
  type Query,
  type QuerySnapshot,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

const VOCABULARY_COLLECTION = "vocabularies";
const LESSON_COLLECTION = "lessons";
const DEFAULT_MAX_FETCH_PER_COURSE = 300;
const FIRESTORE_QUERY_TIMEOUT_MS = 10_000;
const DECK_CACHE_STALE_TIME_MS = CATALOG_QUERY_STALE_TIME_MS;
const MAX_LISTENING_AUDIO_TRACKS = 5;

type CachedValue<T> = {
  data: T;
  updatedAt: number;
};

const lessonsByCourseCache = new Map<ID, CachedValue<ILesson[]>>();
const lessonsByCourseInflight = new Map<ID, Promise<ILesson[]>>();

const vocabularyByCourseCache = new Map<ID, CachedValue<IVocabulary[]>>();
const vocabularyByCourseInflight = new Map<ID, Promise<IVocabulary[]>>();
const vocabularyByIdCache = new Map<ID, IVocabulary>();

function buildTimeoutError(operation: string): Error {
  return new Error(
    `Timed out while loading ${operation}. Please check your connection and retry.`,
  );
}

function isFresh(updatedAt: number, staleTimeMs: number): boolean {
  return Date.now() - updatedAt <= staleTimeMs;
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
        }, FIRESTORE_QUERY_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

async function getDocsCacheFirst(
  targetQuery: Query<DocumentData>,
  options?: {
    minExpectedDocs?: number;
  },
): Promise<QuerySnapshot<DocumentData>> {
  let cachedSnapshot: QuerySnapshot<DocumentData> | null = null;

  try {
    cachedSnapshot = await getDocsFromCache(targetQuery);
    if (cachedSnapshot.docs.length > 0) {
      const minExpectedDocs = options?.minExpectedDocs;
      if (
        typeof minExpectedDocs === "number" &&
        Number.isFinite(minExpectedDocs) &&
        minExpectedDocs > 0 &&
        cachedSnapshot.docs.length < minExpectedDocs
      ) {
        try {
          return await getDocs(targetQuery);
        } catch {
          return cachedSnapshot;
        }
      }

      void getDocs(targetQuery).catch(() => {
        // Keep cache-first rendering resilient on transient refresh failures.
      });

      return cachedSnapshot;
    }
  } catch {
    // Cache may be cold/unavailable, fallback to default source.
  }

  return getDocs(targetQuery);
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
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

function toNumber(value: unknown, fallback: number): number {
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

function shuffle<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
}

function mapVocabularyDocument(
  id: string,
  data: Record<string, unknown>,
): IVocabulary | null {
  const course = normalizeString(data.course);
  const lesson = normalizeString(data.lesson);
  const titleZh = normalizeString(data.titleZh);
  const pinyin = normalizeString(data.pinyin);
  const titleEn = normalizeString(data.titleEn);

  if (!id || !course || !lesson || !titleZh || !pinyin || !titleEn) {
    return null;
  }

  return {
    _id: id,
    course,
    lesson,
    ...(normalizeString(data.reading)
      ? { reading: normalizeString(data.reading) }
      : {}),
    titleZh,
    pinyin,
    titleEn,
    partsOfSpeech: normalizeString(data.partsOfSpeech),
    ...(normalizeString(data.audioUrl)
      ? { audioUrl: normalizeString(data.audioUrl) }
      : {}),
    order: Math.max(0, Math.trunc(toNumber(data.order, 0))),
    createdAt: normalizeString(data.createdAt) || new Date().toISOString(),
    updatedAt: normalizeString(data.updatedAt) || new Date().toISOString(),
  };
}

function primeVocabularyIdCache(items: IVocabulary[]): void {
  for (const item of items) {
    vocabularyByIdCache.set(item._id, item);
  }
}

async function fetchLessonsByCourseIdCached(
  courseId: ID,
  options?: {
    staleTimeMs?: number;
    force?: boolean;
  },
): Promise<ILesson[]> {
  const staleTimeMs = options?.staleTimeMs ?? DECK_CACHE_STALE_TIME_MS;

  if (!options?.force) {
    const cached = lessonsByCourseCache.get(courseId);
    if (cached && isFresh(cached.updatedAt, staleTimeMs)) {
      return cached.data;
    }
  }

  const inflight = lessonsByCourseInflight.get(courseId);
  if (inflight) {
    return inflight;
  }

  const request = withFirestoreTimeout(
    getDocsCacheFirst(
      query(
        collection(firestoreDb, LESSON_COLLECTION),
        where("course", "==", courseId),
        where("isPublished", "==", true),
      ),
    ),
    `lessons for course ${courseId}`,
  )
    .then((snapshot) => {
      const mapped: ILesson[] = [];
      for (const docSnapshot of snapshot.docs) {
        const lesson = mapLessonDocument(
          docSnapshot.id,
          docSnapshot.data() as Record<string, unknown>,
        );

        if (!lesson) {
          continue;
        }

        mapped.push(lesson);
      }

      const ordered = sortLessonsByCourseOrder(mapped);
      lessonsByCourseCache.set(courseId, {
        data: ordered,
        updatedAt: Date.now(),
      });

      return ordered;
    })
    .finally(() => {
      lessonsByCourseInflight.delete(courseId);
    });

  lessonsByCourseInflight.set(courseId, request);
  return request;
}

async function fetchVocabularyByCourseIdCached(
  courseId: ID,
  options?: {
    staleTimeMs?: number;
    force?: boolean;
  },
): Promise<IVocabulary[]> {
  const staleTimeMs = options?.staleTimeMs ?? DECK_CACHE_STALE_TIME_MS;

  if (!options?.force) {
    const cached = vocabularyByCourseCache.get(courseId);
    if (cached && isFresh(cached.updatedAt, staleTimeMs)) {
      return cached.data;
    }
  }

  const inflight = vocabularyByCourseInflight.get(courseId);
  if (inflight) {
    return inflight;
  }

  const request = withFirestoreTimeout(
    getDocsCacheFirst(
      query(
        collection(firestoreDb, VOCABULARY_COLLECTION),
        where("course", "==", courseId),
      ),
    ),
    `vocabulary for course ${courseId}`,
  )
    .then((snapshot) => {
      const mapped: IVocabulary[] = [];
      for (const docSnapshot of snapshot.docs) {
        const vocabulary = mapVocabularyDocument(
          docSnapshot.id,
          docSnapshot.data() as Record<string, unknown>,
        );

        if (!vocabulary) {
          continue;
        }

        mapped.push(vocabulary);
      }

      const ordered = sortVocabularyByOrderMode(mapped, "lesson");
      vocabularyByCourseCache.set(courseId, {
        data: ordered,
        updatedAt: Date.now(),
      });
      primeVocabularyIdCache(ordered);

      return ordered;
    })
    .finally(() => {
      vocabularyByCourseInflight.delete(courseId);
    });

  vocabularyByCourseInflight.set(courseId, request);
  return request;
}

function mapLessonDocument(
  id: string,
  data: Record<string, unknown>,
): ILesson | null {
  const course = normalizeString(data.course);
  const slug = normalizeString(data.slug);
  const type = data.type === "workbook" ? "workbook" : "standard";
  const titleZh = normalizeString(data.titleZh);
  const titleEn = normalizeString(data.titleEn);
  const titlePinyin = normalizeString(data.titlePinyin);
  const listeningAudioUrls = normalizeStringArray(data.listeningAudioUrls);
  const listeningAudioUrl =
    listeningAudioUrls[0] ?? normalizeString(data.listeningAudioUrl);

  if (!id || !course || !slug || !titleZh || !titleEn || !titlePinyin) {
    return null;
  }

  return {
    _id: id,
    course,
    slug,
    type,
    titleZh,
    titleEn,
    titlePinyin,
    ...(listeningAudioUrl ? { listeningAudioUrl } : {}),
    ...(listeningAudioUrls.length > 0 ? { listeningAudioUrls } : {}),
    order: Math.max(0, Math.trunc(toNumber(data.order, 0))),
    isPublished: data.isPublished === true,
    createdAt: normalizeString(data.createdAt) || new Date().toISOString(),
    updatedAt: normalizeString(data.updatedAt) || new Date().toISOString(),
  };
}

export function sortVocabularyByOrderMode(
  items: IVocabulary[],
  orderMode: VocabGymOrderMode,
): IVocabulary[] {
  if (orderMode === "random") {
    return shuffle(items);
  }

  if (orderMode === "alpha-asc") {
    return [...items].sort((left, right) =>
      left.pinyin.localeCompare(right.pinyin, undefined, {
        sensitivity: "base",
      }),
    );
  }

  if (orderMode === "alpha-desc") {
    return [...items].sort((left, right) =>
      right.pinyin.localeCompare(left.pinyin, undefined, {
        sensitivity: "base",
      }),
    );
  }

  return [...items].sort((left, right) => {
    if (left.course !== right.course) {
      return left.course.localeCompare(right.course);
    }

    if (left.lesson !== right.lesson) {
      return left.lesson.localeCompare(right.lesson);
    }

    if (left.order !== right.order) {
      return left.order - right.order;
    }

    return left._id.localeCompare(right._id);
  });
}

export function sortLessonsByCourseOrder(items: ILesson[]): ILesson[] {
  return [...items].sort((left, right) => {
    const leftCourseId =
      typeof left.course === "string" ? left.course : left.course._id;
    const rightCourseId =
      typeof right.course === "string" ? right.course : right.course._id;

    if (leftCourseId !== rightCourseId) {
      return leftCourseId.localeCompare(rightCourseId);
    }

    if (left.order !== right.order) {
      return left.order - right.order;
    }

    return left._id.localeCompare(right._id);
  });
}

export async function fetchLessonsByCourseIds(
  courseIds: ID[],
): Promise<ILesson[]> {
  const normalizedCourseIds = Array.from(
    new Set(courseIds.map((entry) => normalizeString(entry)).filter(Boolean)),
  );

  if (normalizedCourseIds.length < 1) {
    return [];
  }

  const entries = await Promise.allSettled(
    normalizedCourseIds.map((courseId) =>
      fetchLessonsByCourseIdCached(courseId),
    ),
  );

  const flattened: ILesson[] = [];
  let rejectedCount = 0;

  for (const entry of entries) {
    if (entry.status === "fulfilled") {
      flattened.push(...entry.value);
      continue;
    }

    rejectedCount += 1;
  }

  if (flattened.length < 1 && rejectedCount === normalizedCourseIds.length) {
    throw buildTimeoutError("lessons catalog");
  }

  return sortLessonsByCourseOrder(flattened);
}

export async function fetchVocabularyByCourseIds(options: {
  courseIds: ID[];
  maxFetchPerCourse?: number | null;
}): Promise<IVocabulary[]> {
  const normalizedCourseIds = Array.from(
    new Set(
      options.courseIds
        .map((entry) => normalizeString(entry))
        .filter((entry) => Boolean(entry)),
    ),
  );

  if (normalizedCourseIds.length < 1) {
    return [];
  }

  const maxFetchPerCourse =
    options.maxFetchPerCourse === null
      ? null
      : Math.max(
          1,
          Math.trunc(
            options.maxFetchPerCourse ?? DEFAULT_MAX_FETCH_PER_COURSE,
          ),
        );

  const entries = await Promise.allSettled(
    normalizedCourseIds.map((courseId) =>
      fetchVocabularyByCourseIdCached(courseId),
    ),
  );

  const flattened: IVocabulary[] = [];
  let rejectedCount = 0;

  for (const entry of entries) {
    if (entry.status === "fulfilled") {
      const courseItems = entry.value;
      flattened.push(
        ...(maxFetchPerCourse === null
          ? courseItems
          : courseItems.slice(0, maxFetchPerCourse)),
      );
      continue;
    }

    rejectedCount += 1;
  }

  if (flattened.length < 1 && rejectedCount === normalizedCourseIds.length) {
    throw buildTimeoutError("Daily Dose vocabulary list");
  }

  primeVocabularyIdCache(flattened);
  return flattened;
}

export async function fetchVocabularyByIds(
  vocabularyIds: ID[],
): Promise<IVocabulary[]> {
  const normalizedIds = Array.from(
    new Set(
      vocabularyIds
        .map((entry) => normalizeString(entry))
        .filter((entry) => Boolean(entry)),
    ),
  );

  if (normalizedIds.length < 1) {
    return [];
  }

  const foundById = new Map<ID, IVocabulary>();
  const missingIds: ID[] = [];

  for (const id of normalizedIds) {
    const cached = vocabularyByIdCache.get(id);
    if (cached) {
      foundById.set(id, cached);
      continue;
    }

    missingIds.push(id);
  }

  if (missingIds.length < 1) {
    return normalizedIds
      .map((id) => foundById.get(id))
      .filter((entry): entry is IVocabulary => Boolean(entry));
  }

  const idChunks = chunk(missingIds, 30);
  const responses = await Promise.all(
    idChunks.map(async (idChunk) => {
      try {
        const snapshot = await withFirestoreTimeout(
          getDocsCacheFirst(
            query(
              collection(firestoreDb, VOCABULARY_COLLECTION),
              where(documentId(), "in", idChunk),
            ),
          ),
          "planned Daily Dose vocabulary",
        );

        return {
          timedOut: false,
          snapshot,
        };
      } catch {
        return {
          timedOut: true,
          snapshot: null,
        };
      }
    }),
  );

  const mapped: IVocabulary[] = [];
  let timedOutCount = 0;

  for (const response of responses) {
    if (response.timedOut) {
      timedOutCount += 1;
      continue;
    }

    if (!response.snapshot) {
      continue;
    }

    for (const docSnapshot of response.snapshot.docs) {
      const vocabulary = mapVocabularyDocument(
        docSnapshot.id,
        docSnapshot.data() as Record<string, unknown>,
      );

      if (!vocabulary) {
        continue;
      }

      mapped.push(vocabulary);
      foundById.set(vocabulary._id, vocabulary);
      vocabularyByIdCache.set(vocabulary._id, vocabulary);
    }
  }

  if (
    mapped.length < 1 &&
    foundById.size < 1 &&
    timedOutCount === idChunks.length
  ) {
    throw buildTimeoutError("today's planned vocabulary");
  }

  return normalizedIds
    .map((id) => foundById.get(id))
    .filter((entry): entry is IVocabulary => Boolean(entry));
}
