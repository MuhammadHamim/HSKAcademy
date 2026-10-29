import type { ICourse, ILesson, LessonType } from "@repo/types";
import {
  Timestamp,
  collection,
  documentId,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentData,
  type Query,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

const COURSE_COLLECTION = "courses";
const LESSON_COLLECTION = "lessons";
const DEFAULT_PAGE_SIZE = 24;
const COURSE_LEVEL_MIN = 1;
const COURSE_LEVEL_MAX = 9;
const COURSE_ORDER_MIN = 0;
const LESSON_ORDER_MIN = 1;
const COURSE_SLUG_PATTERN = /^[a-z0-9-]+$/;
const MAX_LISTENING_AUDIO_TRACKS = 5;
const FIRESTORE_READ_TIMEOUT_MS = 20_000;

async function withFirestoreReadTimeout<T>(
  operation: Promise<T>,
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<T>((_, reject) => {
        timeoutId = setTimeout(
          () =>
            reject(
              new Error(
                "Course data is taking too long to load. Check your connection and retry.",
              ),
            ),
          FIRESTORE_READ_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export type CoursesPageCursor = {
  order: number;
  id: string;
} | null;

export type PublishedCoursesPage = {
  items: ICourse[];
  nextCursor: CoursesPageCursor;
};

type FirestoreCourse = {
  name?: unknown;
  slug?: unknown;
  level?: unknown;
  version?: unknown;
  titleZh?: unknown;
  titleEn?: unknown;
  titlePinyin?: unknown;
  description?: unknown;
  isPublished?: unknown;
  order?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

type FirestoreLesson = {
  course?: unknown;
  slug?: unknown;
  type?: unknown;
  titleZh?: unknown;
  titleEn?: unknown;
  titlePinyin?: unknown;
  listeningAudioUrl?: unknown;
  listeningAudioUrls?: unknown;
  order?: unknown;
  isPublished?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function normalizeNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function normalizeInteger(value: unknown): number | null {
  const numericValue =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(numericValue)) {
    return null;
  }

  if (!Number.isInteger(numericValue)) {
    return null;
  }

  return numericValue;
}

function normalizeCourseLevel(value: unknown): number | null {
  const parsed = normalizeInteger(value);

  if (parsed === null) {
    return null;
  }

  if (parsed < COURSE_LEVEL_MIN || parsed > COURSE_LEVEL_MAX) {
    return null;
  }

  return parsed;
}

function normalizeCourseOrder(value: unknown): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < COURSE_ORDER_MIN) {
    return 0;
  }

  return parsed;
}

function normalizeLessonOrder(value: unknown): number | null {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < LESSON_ORDER_MIN) {
    return null;
  }

  return parsed;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }

    if (normalized === "false") {
      return false;
    }
  }

  return fallback;
}

function normalizeCourseSlug(value: unknown): string | null {
  const normalized = normalizeNonEmptyString(value)?.toLowerCase() ?? null;
  if (!normalized) {
    return null;
  }

  return COURSE_SLUG_PATTERN.test(normalized) ? normalized : null;
}

function normalizeOptionalUrl(value: unknown): string | undefined {
  const normalized = normalizeString(value, "").trim();
  if (!normalized) {
    return undefined;
  }

  try {
    const parsed = new URL(normalized);
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function normalizeUrlList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of value) {
    const candidate = normalizeOptionalUrl(item);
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

function normalizeTimestamp(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return fallbackIso;
}

function normalizeLessonType(value: unknown): LessonType {
  return value === "workbook" ? "workbook" : "standard";
}

function mapCourseSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ICourse | null {
  const data = snapshot.data() as FirestoreCourse;
  const id = normalizeNonEmptyString(snapshot.id);
  const nowIso = new Date().toISOString();

  if (!id) {
    return null;
  }

  const name = normalizeNonEmptyString(data.name);
  const slug = normalizeCourseSlug(data.slug);
  const level = normalizeCourseLevel(data.level);
  const titleZh = normalizeNonEmptyString(data.titleZh);
  const titleEn = normalizeNonEmptyString(data.titleEn);

  if (!name || !slug || level === null || !titleZh || !titleEn) {
    return null;
  }

  const titlePinyin = normalizeNonEmptyString(data.titlePinyin) ?? titleZh;

  return {
    _id: id,
    name,
    slug,
    level,
    version: data.version === "HSK3.0" ? "HSK3.0" : "HSK2.0",
    titleZh,
    titleEn,
    titlePinyin,
    description: normalizeString(data.description, "").trim(),
    isPublished: normalizeBoolean(data.isPublished, false),
    order: normalizeCourseOrder(data.order),
    createdAt: normalizeTimestamp(data.createdAt, nowIso),
    updatedAt: normalizeTimestamp(data.updatedAt, nowIso),
  };
}

function mapLessonSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ILesson | null {
  const data = snapshot.data() as FirestoreLesson;
  const id = normalizeNonEmptyString(snapshot.id);
  const nowIso = new Date().toISOString();

  if (!id) {
    return null;
  }

  const courseId = normalizeNonEmptyString(data.course);
  const slug = normalizeNonEmptyString(data.slug);
  const titleZh = normalizeNonEmptyString(data.titleZh);
  const titleEn = normalizeNonEmptyString(data.titleEn);
  const order = normalizeLessonOrder(data.order);

  if (!courseId || !slug || !titleZh || !titleEn || order === null) {
    return null;
  }

  const titlePinyin = normalizeNonEmptyString(data.titlePinyin) ?? titleZh;
  const listeningAudioUrls = normalizeUrlList(data.listeningAudioUrls);
  const listeningAudioUrl =
    listeningAudioUrls[0] ?? normalizeOptionalUrl(data.listeningAudioUrl);

  return {
    _id: id,
    course: courseId,
    slug,
    type: normalizeLessonType(data.type),
    titleZh,
    titleEn,
    titlePinyin,
    ...(listeningAudioUrl ? { listeningAudioUrl } : {}),
    ...(listeningAudioUrls.length > 0 ? { listeningAudioUrls } : {}),
    order,
    isPublished: normalizeBoolean(data.isPublished, false),
    createdAt: normalizeTimestamp(data.createdAt, nowIso),
    updatedAt: normalizeTimestamp(data.updatedAt, nowIso),
  };
}

function compareByOrderThenId<T extends { order: number; _id: string }>(
  left: T,
  right: T,
): number {
  if (left.order !== right.order) {
    return left.order - right.order;
  }

  return left._id.localeCompare(right._id);
}

function isIndexBuildingOrMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const firebaseError = error as { code?: unknown };
  return firebaseError.code === "failed-precondition";
}

async function getDocsCacheFirst(
  targetQuery: Query<DocumentData>,
  options?: {
    minExpectedDocs?: number;
  },
  source: "cache-first" | "server" = "cache-first",
): Promise<QuerySnapshot<DocumentData>> {
  if (source === "server") {
    return getDocsFromServer(targetQuery);
  }
  let cachedSnapshot: QuerySnapshot<DocumentData> | null = null;

  try {
    cachedSnapshot = await withFirestoreReadTimeout(
      getDocsFromCache(targetQuery),
    );
    if (cachedSnapshot.docs.length > 0) {
      const minExpectedDocs = options?.minExpectedDocs;

      // A broader query can read a partial subset from local cache
      // (for example, after a smaller-limit query). In that case,
      // prefer an authoritative server fetch and only fall back if needed.
      if (
        typeof minExpectedDocs === "number" &&
        Number.isFinite(minExpectedDocs) &&
        minExpectedDocs > 0 &&
        cachedSnapshot.docs.length < minExpectedDocs
      ) {
        try {
          return await withFirestoreReadTimeout(getDocs(targetQuery));
        } catch {
          return cachedSnapshot;
        }
      }

      // Refresh local cache in background without blocking first paint.
      void getDocs(targetQuery).catch(() => {
        // Ignore background refresh failures.
      });

      return cachedSnapshot;
    }
  } catch {
    // Fallback to network/default source when cache is unavailable.
  }

  return withFirestoreReadTimeout(getDocs(targetQuery));
}

async function fetchPublishedCoursesPageWithIndexedQuery(options: {
  pageSize: number;
  cursor: CoursesPageCursor;
}): Promise<PublishedCoursesPage> {
  const constraints: QueryConstraint[] = [
    where("isPublished", "==", true),
    orderBy("order", "asc"),
    orderBy(documentId(), "asc"),
    limit(options.pageSize),
  ];

  if (
    options.cursor &&
    Number.isFinite(options.cursor.order) &&
    typeof options.cursor.id === "string" &&
    options.cursor.id.trim().length > 0
  ) {
    constraints.push(
      startAfter(options.cursor.order, options.cursor.id.trim()),
    );
  }

  const snapshot = await getDocsCacheFirst(
    query(collection(firestoreDb, COURSE_COLLECTION), ...constraints),
    {
      minExpectedDocs: options.pageSize,
    },
  );

  const items: ICourse[] = [];
  let lastItemCursor: Exclude<CoursesPageCursor, null> | null = null;

  for (const docSnapshot of snapshot.docs) {
    const mappedCourse = mapCourseSnapshot(docSnapshot);
    if (!mappedCourse) {
      continue;
    }

    items.push(mappedCourse);
    lastItemCursor = {
      order: mappedCourse.order,
      id: mappedCourse._id,
    };
  }

  return {
    items,
    nextCursor:
      snapshot.docs.length === options.pageSize ? lastItemCursor : null,
  };
}

async function fetchPublishedCoursesPageWithClientFallback(options: {
  pageSize: number;
  cursor: CoursesPageCursor;
}): Promise<PublishedCoursesPage> {
  const snapshot = await getDocsCacheFirst(
    query(
      collection(firestoreDb, COURSE_COLLECTION),
      where("isPublished", "==", true),
    ),
    {
      minExpectedDocs: options.pageSize,
    },
  );

  const allItems: ICourse[] = [];

  for (const docSnapshot of snapshot.docs) {
    const mappedCourse = mapCourseSnapshot(docSnapshot);
    if (!mappedCourse) {
      continue;
    }

    allItems.push(mappedCourse);
  }

  allItems.sort(compareByOrderThenId);

  const normalizedCursor =
    options.cursor &&
    Number.isFinite(options.cursor.order) &&
    typeof options.cursor.id === "string" &&
    options.cursor.id.trim().length > 0
      ? {
          order: options.cursor.order,
          id: options.cursor.id.trim(),
        }
      : null;

  const startIndex = normalizedCursor
    ? allItems.findIndex(
        (item) =>
          item.order > normalizedCursor.order ||
          (item.order === normalizedCursor.order &&
            item._id.localeCompare(normalizedCursor.id) > 0),
      )
    : 0;

  if (startIndex < 0) {
    return {
      items: [],
      nextCursor: null,
    };
  }

  const items = allItems.slice(startIndex, startIndex + options.pageSize);
  const hasMore = startIndex + options.pageSize < allItems.length;
  const lastItem = items[items.length - 1] ?? null;

  return {
    items,
    nextCursor:
      hasMore && lastItem
        ? {
            order: lastItem.order,
            id: lastItem._id,
          }
        : null,
  };
}

export async function fetchPublishedCoursesPage(options?: {
  pageSize?: number;
  cursor?: CoursesPageCursor;
}): Promise<PublishedCoursesPage> {
  const pageSize = Math.max(
    1,
    Math.trunc(options?.pageSize ?? DEFAULT_PAGE_SIZE),
  );
  const cursor = options?.cursor ?? null;

  try {
    return await fetchPublishedCoursesPageWithIndexedQuery({
      pageSize,
      cursor,
    });
  } catch (error) {
    if (!isIndexBuildingOrMissingError(error)) {
      throw error;
    }

    return fetchPublishedCoursesPageWithClientFallback({ pageSize, cursor });
  }
}

export async function fetchPublishedCourses(options?: {
  limit?: number;
}): Promise<ICourse[]> {
  const maxItems = options?.limit;
  const pageSize =
    typeof maxItems === "number" && Number.isFinite(maxItems)
      ? Math.max(1, Math.trunc(maxItems))
      : DEFAULT_PAGE_SIZE;

  const page = await fetchPublishedCoursesPage({ pageSize, cursor: null });
  return page.items;
}

export async function fetchPublishedCourseBySlug(
  courseSlug: string,
  options?: { source?: "cache-first" | "server" },
): Promise<ICourse> {
  const normalizedSlug = courseSlug.trim().toLowerCase();
  if (!normalizedSlug || !COURSE_SLUG_PATTERN.test(normalizedSlug)) {
    throw new Error("Course slug is required.");
  }

  const snapshot = await getDocsCacheFirst(
    query(
      collection(firestoreDb, COURSE_COLLECTION),
      where("slug", "==", normalizedSlug),
      where("isPublished", "==", true),
      limit(1),
    ),
    undefined,
    options?.source,
  );

  const firstDoc = snapshot.docs[0];
  if (!firstDoc) {
    throw new Error("Course not found.");
  }

  const course = mapCourseSnapshot(firstDoc);
  if (!course) {
    throw new Error("Course not found.");
  }

  return course;
}

export async function fetchPublishedLessonsByCourseId(
  courseId: string,
  options?: { source?: "cache-first" | "server" },
): Promise<ILesson[]> {
  const normalizedCourseId = courseId.trim();
  if (!normalizedCourseId) {
    return [];
  }

  let lessonDocSnapshots: QueryDocumentSnapshot<DocumentData>[] = [];

  try {
    lessonDocSnapshots = (
      await getDocsCacheFirst(
        query(
          collection(firestoreDb, LESSON_COLLECTION),
          where("course", "==", normalizedCourseId),
          where("isPublished", "==", true),
          orderBy("order", "asc"),
          orderBy(documentId(), "asc"),
        ),
        undefined,
        options?.source,
      )
    ).docs as QueryDocumentSnapshot<DocumentData>[];
  } catch (error) {
    if (!isIndexBuildingOrMissingError(error)) {
      throw error;
    }

    lessonDocSnapshots = (
      await getDocsCacheFirst(
        query(
          collection(firestoreDb, LESSON_COLLECTION),
          where("course", "==", normalizedCourseId),
          where("isPublished", "==", true),
        ),
        undefined,
        options?.source,
      )
    ).docs as QueryDocumentSnapshot<DocumentData>[];
  }

  const lessons: ILesson[] = [];
  for (const docSnapshot of lessonDocSnapshots) {
    const mappedLesson = mapLessonSnapshot(docSnapshot);
    if (mappedLesson) {
      lessons.push(mappedLesson);
    }
  }

  lessons.sort(compareByOrderThenId);

  return lessons;
}

export async function fetchPublishedLessonsByCourseSlug(
  courseSlug: string,
): Promise<ILesson[]> {
  const course = await fetchPublishedCourseBySlug(courseSlug);
  return fetchPublishedLessonsByCourseId(course._id);
}
