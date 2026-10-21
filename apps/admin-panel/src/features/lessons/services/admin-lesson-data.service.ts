import type { ILesson, LessonType } from "@repo/types";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { ensureFirebaseAdminAccess } from "@/lib/firebase/admin-access";
import { firestoreDb } from "@/lib/firebase/client";
import { recordManagerActivity } from "@/lib/firebase/manager-activity";

const LESSON_COLLECTION = "lessons";
const DEFAULT_LIMIT = 300;
const MAX_LIMIT = 3000;
const MAX_LISTENING_AUDIO_TRACKS = 5;

type AdminLessonQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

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

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeOptionalString(value: unknown): string | undefined {
  const normalized = normalizeString(value);
  return normalized.length > 0 ? normalized : undefined;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const deduped = new Set<string>();
  const normalized: string[] = [];

  for (const item of value) {
    const candidate = normalizeString(item);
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

function resolveListeningAudioUrls(value: {
  listeningAudioUrl?: unknown;
  listeningAudioUrls?: unknown;
}): string[] {
  const fromList = normalizeStringArray(value.listeningAudioUrls);
  if (fromList.length > 0) {
    return fromList;
  }

  const single = normalizeOptionalString(value.listeningAudioUrl);
  return single ? [single] : [];
}

function normalizeBoolean(value: unknown, fallback = false): boolean {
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

function normalizeInteger(value: unknown): number | null {
  const numeric =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) {
    return null;
  }

  return numeric;
}

function normalizeOrder(value: unknown): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 1) {
    return 1;
  }

  return parsed;
}

function normalizeLimit(value: unknown): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 1) {
    return DEFAULT_LIMIT;
  }

  return Math.min(parsed, MAX_LIMIT);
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

function ensureCreateLessonPayload(payload: Partial<ILesson>): {
  course: string;
  slug: string;
  type: LessonType;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  listeningAudioUrl?: string;
  listeningAudioUrls?: string[];
  order: number;
  isPublished: boolean;
} {
  const course = normalizeString(payload.course);
  const slug = normalizeString(payload.slug);
  const type = normalizeLessonType(payload.type);
  const titleZh = normalizeString(payload.titleZh);
  const titleEn = normalizeString(payload.titleEn);
  const titlePinyin = normalizeString(payload.titlePinyin) || titleZh;
  const listeningAudioUrls = resolveListeningAudioUrls(payload);
  const listeningAudioUrl = listeningAudioUrls[0];

  if (!course || !slug || !titleZh || !titleEn) {
    throw new Error(
      "Lesson payload is missing required fields (course, slug, titleZh, titleEn).",
    );
  }

  return {
    course,
    slug,
    type,
    titleZh,
    titleEn,
    titlePinyin,
    ...(listeningAudioUrl ? { listeningAudioUrl } : {}),
    ...(listeningAudioUrls.length > 0 ? { listeningAudioUrls } : {}),
    order: normalizeOrder(payload.order),
    isPublished: normalizeBoolean(payload.isPublished, false),
  };
}

function mapLessonDoc(docId: string, raw: FirestoreLesson): ILesson | null {
  const nowIso = new Date().toISOString();

  const course = normalizeString(raw.course);
  const slug = normalizeString(raw.slug);
  const titleZh = normalizeString(raw.titleZh);
  const titleEn = normalizeString(raw.titleEn);

  if (!docId || !course || !slug || !titleZh || !titleEn) {
    return null;
  }

  const listeningAudioUrls = resolveListeningAudioUrls(raw);
  const listeningAudioUrl = listeningAudioUrls[0];

  return {
    _id: docId,
    course,
    slug,
    type: normalizeLessonType(raw.type),
    titleZh,
    titleEn,
    titlePinyin: normalizeString(raw.titlePinyin) || titleZh,
    ...(listeningAudioUrl ? { listeningAudioUrl } : {}),
    ...(listeningAudioUrls.length > 0 ? { listeningAudioUrls } : {}),
    order: normalizeOrder(raw.order),
    isPublished: normalizeBoolean(raw.isPublished, false),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

function matchesLessonFilters(
  item: ILesson,
  params?: AdminLessonQueryParams,
): boolean {
  const course = normalizeString(params?.course);
  const type = normalizeString(params?.type);
  const search = normalizeString(params?.search).toLowerCase();

  if (course && item.course !== course) {
    return false;
  }

  if (type && item.type !== type) {
    return false;
  }

  if (!search) {
    return true;
  }

  const haystack = [item.slug, item.titleEn, item.titleZh, item.titlePinyin]
    .join("\n")
    .toLowerCase();

  return haystack.includes(search);
}

function sortLessons(
  items: ILesson[],
  params?: AdminLessonQueryParams,
): ILesson[] {
  const sort = normalizeString(params?.sort);
  const sorted = [...items];

  sorted.sort((left, right) => {
    if (sort === "-order") {
      return right.order - left.order;
    }

    return left.order - right.order;
  });

  return sorted;
}

async function fetchLessonsFromFirestore(
  params?: AdminLessonQueryParams,
): Promise<ILesson[]> {
  await ensureFirebaseAdminAccess();

  const snapshot = await getDocs(
    query(collection(firestoreDb, LESSON_COLLECTION), orderBy("order", "asc")),
  );

  const mapped: ILesson[] = [];

  for (const item of snapshot.docs) {
    const normalized = mapLessonDoc(item.id, item.data() as FirestoreLesson);
    if (normalized && matchesLessonFilters(normalized, params)) {
      mapped.push(normalized);
    }
  }

  const sorted = sortLessons(mapped, params);
  const limitValue = normalizeLimit(params?.limit);
  return sorted.slice(0, limitValue);
}

async function createLessonInFirestore(
  payload: Partial<ILesson>,
): Promise<ILesson> {
  await ensureFirebaseAdminAccess();

  const normalized = ensureCreateLessonPayload(payload);
  const nowIso = new Date().toISOString();

  const lessonRef = doc(collection(firestoreDb, LESSON_COLLECTION));

  await setDoc(lessonRef, {
    ...normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    _id: lessonRef.id,
    ...normalized,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

async function updateLessonInFirestore(
  id: string,
  payload: Partial<ILesson>,
): Promise<ILesson> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Lesson id is required.");
  }

  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (payload.course !== undefined) {
    const course = normalizeString(payload.course);
    if (!course) {
      throw new Error("course is required.");
    }

    updates.course = course;
  }

  if (payload.slug !== undefined) {
    const slug = normalizeString(payload.slug);
    if (!slug) {
      throw new Error("slug is required.");
    }

    updates.slug = slug;
  }

  if (payload.type !== undefined) {
    updates.type = normalizeLessonType(payload.type);
  }

  if (payload.titleZh !== undefined) {
    const titleZh = normalizeString(payload.titleZh);
    if (!titleZh) {
      throw new Error("titleZh is required.");
    }

    updates.titleZh = titleZh;
  }

  if (payload.titleEn !== undefined) {
    const titleEn = normalizeString(payload.titleEn);
    if (!titleEn) {
      throw new Error("titleEn is required.");
    }

    updates.titleEn = titleEn;
  }

  if (payload.titlePinyin !== undefined) {
    updates.titlePinyin = normalizeString(payload.titlePinyin);
  }

  if (
    payload.listeningAudioUrl !== undefined ||
    payload.listeningAudioUrls !== undefined
  ) {
    const listeningAudioUrls = resolveListeningAudioUrls(payload);
    updates.listeningAudioUrls = listeningAudioUrls;
    updates.listeningAudioUrl = listeningAudioUrls[0] ?? "";
  }

  if (payload.order !== undefined) {
    updates.order = normalizeOrder(payload.order);
  }

  if (payload.isPublished !== undefined) {
    updates.isPublished = Boolean(payload.isPublished);
  }

  const lessonRef = doc(firestoreDb, LESSON_COLLECTION, normalizedId);
  await updateDoc(lessonRef, updates);

  const snapshot = await getDoc(lessonRef);
  if (!snapshot.exists()) {
    throw new Error("Lesson not found.");
  }

  const mapped = mapLessonDoc(snapshot.id, snapshot.data() as FirestoreLesson);
  if (!mapped) {
    throw new Error("Updated lesson payload is invalid.");
  }

  return mapped;
}

async function toggleLessonPublishInFirestore(id: string): Promise<ILesson> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Lesson id is required.");
  }

  const lessonRef = doc(firestoreDb, LESSON_COLLECTION, normalizedId);
  const snapshot = await getDoc(lessonRef);
  if (!snapshot.exists()) {
    throw new Error("Lesson not found.");
  }

  const mapped = mapLessonDoc(snapshot.id, snapshot.data() as FirestoreLesson);
  if (!mapped) {
    throw new Error("Lesson payload is invalid.");
  }

  await updateDoc(lessonRef, {
    isPublished: !mapped.isPublished,
    updatedAt: serverTimestamp(),
  });

  return {
    ...mapped,
    isPublished: !mapped.isPublished,
    updatedAt: new Date().toISOString(),
  };
}

async function deleteLessonInFirestore(id: string): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Lesson id is required.");
  }

  await deleteDoc(doc(firestoreDb, LESSON_COLLECTION, normalizedId));
  return null;
}

export async function createAdminLessonData(
  payload: Partial<ILesson>,
  _accessToken?: string,
): Promise<ILesson> {
  const result = await createLessonInFirestore(payload);
  await recordManagerActivity({
    action: "create",
    resource: "lesson",
    resourceId: result._id,
  });
  return result;
}

export async function updateAdminLessonData(
  id: string,
  payload: Partial<ILesson>,
  _accessToken?: string,
): Promise<ILesson> {
  const result = await updateLessonInFirestore(id, payload);
  await recordManagerActivity({
    action: "update",
    resource: "lesson",
    resourceId: id,
  });
  return result;
}

export async function toggleAdminLessonPublishData(
  id: string,
  _accessToken?: string,
): Promise<ILesson> {
  return toggleLessonPublishInFirestore(id);
}

export async function deleteAdminLessonData(
  id: string,
  _accessToken?: string,
): Promise<null> {
  const result = await deleteLessonInFirestore(id);
  await recordManagerActivity({
    action: "delete",
    resource: "lesson",
    resourceId: id,
  });
  return result;
}

export async function fetchAdminLessonsData(
  params?: AdminLessonQueryParams,
): Promise<ILesson[]> {
  return fetchLessonsFromFirestore(params);
}
