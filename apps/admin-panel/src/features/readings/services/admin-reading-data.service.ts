import type { IContentBlock, IReading } from "@repo/types";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

const READING_COLLECTION = "readings";
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 3000;

type AdminReadingQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

type FirestoreContentBlock = {
  _id?: unknown;
  narrator?: unknown;
  textZh?: unknown;
  textPinyin?: unknown;
  textEn?: unknown;
  textAudio?: unknown;
  order?: unknown;
};

type FirestoreReading = {
  course?: unknown;
  lesson?: unknown;
  titleZh?: unknown;
  titlePinyin?: unknown;
  titleEn?: unknown;
  listeningUrl?: unknown;
  order?: unknown;
  content?: unknown;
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
  if (parsed === null || parsed < 0) {
    return 0;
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

function normalizeContentBlocks(value: unknown): IContentBlock[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const blocks: IContentBlock[] = [];

  for (const [index, rawItem] of value.entries()) {
    if (!rawItem || typeof rawItem !== "object") {
      continue;
    }

    const item = rawItem as FirestoreContentBlock;
    const textZh = normalizeString(item.textZh);

    if (!textZh) {
      continue;
    }

    blocks.push({
      ...(normalizeOptionalString(item._id)
        ? { _id: normalizeString(item._id) }
        : {}),
      ...(normalizeOptionalString(item.narrator)
        ? { narrator: normalizeString(item.narrator) }
        : {}),
      textZh,
      textPinyin: normalizeString(item.textPinyin),
      textEn: normalizeString(item.textEn),
      ...(normalizeOptionalString(item.textAudio)
        ? { textAudio: normalizeString(item.textAudio) }
        : {}),
      order: normalizeOrder(item.order ?? index + 1),
    });
  }

  return blocks;
}

function ensureReadingContent(value: unknown): IContentBlock[] {
  const blocks = normalizeContentBlocks(value);
  if (blocks.length < 1) {
    throw new Error("Reading content must include at least one valid block.");
  }

  return blocks;
}

function ensureReadingPayload(payload: Partial<IReading>): {
  course: string;
  lesson: string;
  titleZh: string;
  titlePinyin: string;
  titleEn: string;
  listeningUrl?: string;
  order: number;
  content: IContentBlock[];
} {
  const course = normalizeString(payload.course);
  const lesson = normalizeString(payload.lesson);
  const titleZh = normalizeString(payload.titleZh);
  const titlePinyin = normalizeString(payload.titlePinyin);
  const titleEn = normalizeString(payload.titleEn);
  const listeningUrl = normalizeOptionalString(payload.listeningUrl);
  const content = ensureReadingContent(payload.content);

  if (!course || !lesson || !titleZh) {
    throw new Error(
      "Reading payload is missing required fields (course, lesson, titleZh).",
    );
  }

  return {
    course,
    lesson,
    titleZh,
    titlePinyin,
    titleEn,
    ...(listeningUrl ? { listeningUrl } : {}),
    order: normalizeOrder(payload.order),
    content,
  };
}

async function ensureFirebaseAdminAccess(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error(
      "Firebase admin session is missing. Sign in again with Firebase-enabled admin access.",
    );
  }

  const token = await user.getIdTokenResult();
  const role = normalizeString(token.claims.role).toLowerCase();
  const isAdmin = role === "admin" || token.claims.admin === true;

  if (!isAdmin) {
    throw new Error(
      "Firebase account is missing admin claim. Assign role=admin (or admin=true) custom claim.",
    );
  }
}

function mapReadingDoc(docId: string, raw: FirestoreReading): IReading | null {
  const nowIso = new Date().toISOString();

  const course = normalizeString(raw.course);
  const lesson = normalizeString(raw.lesson);
  const titleZh = normalizeString(raw.titleZh);

  if (!docId || !course || !lesson || !titleZh) {
    return null;
  }

  return {
    _id: docId,
    course,
    lesson,
    titleZh,
    titlePinyin: normalizeString(raw.titlePinyin),
    titleEn: normalizeString(raw.titleEn),
    ...(normalizeOptionalString(raw.listeningUrl)
      ? { listeningUrl: normalizeString(raw.listeningUrl) }
      : {}),
    order: normalizeOrder(raw.order),
    content: normalizeContentBlocks(raw.content),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

function matchesReadingFilters(
  item: IReading,
  params?: AdminReadingQueryParams,
): boolean {
  const course = normalizeString(params?.course);
  const lesson = normalizeString(params?.lesson);
  const search = normalizeString(params?.search).toLowerCase();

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
    String(item.order),
    ...item.content.map((block) => `${block.textZh} ${block.textEn}`),
  ]
    .join("\n")
    .toLowerCase();

  return haystack.includes(search);
}

async function fetchAdminReadingsFromFirestore(
  params?: AdminReadingQueryParams,
): Promise<IReading[]> {
  await ensureFirebaseAdminAccess();

  const snapshot = await getDocs(
    query(collection(firestoreDb, READING_COLLECTION)),
  );

  const mapped: IReading[] = [];

  for (const item of snapshot.docs) {
    const normalized = mapReadingDoc(item.id, item.data() as FirestoreReading);
    if (normalized && matchesReadingFilters(normalized, params)) {
      mapped.push(normalized);
    }
  }

  mapped.sort((left, right) => {
    if (left.order !== right.order) {
      return left.order - right.order;
    }

    return left._id.localeCompare(right._id);
  });

  const requestedLimit = normalizeLimit(params?.limit);
  return mapped.slice(0, requestedLimit);
}

async function createReadingInFirestore(
  payload: Partial<IReading>,
): Promise<IReading> {
  await ensureFirebaseAdminAccess();

  const normalized = ensureReadingPayload(payload);
  const nowIso = new Date().toISOString();

  const readingRef = doc(collection(firestoreDb, READING_COLLECTION));

  await setDoc(readingRef, {
    ...normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    _id: readingRef.id,
    ...normalized,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

async function updateReadingInFirestore(
  id: string,
  payload: Partial<IReading>,
): Promise<IReading> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Reading id is required.");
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

  if (payload.lesson !== undefined) {
    const lesson = normalizeString(payload.lesson);
    if (!lesson) {
      throw new Error("lesson is required.");
    }

    updates.lesson = lesson;
  }

  if (payload.titleZh !== undefined) {
    const titleZh = normalizeString(payload.titleZh);
    if (!titleZh) {
      throw new Error("titleZh is required.");
    }

    updates.titleZh = titleZh;
  }

  if (payload.titlePinyin !== undefined) {
    updates.titlePinyin = normalizeString(payload.titlePinyin);
  }

  if (payload.titleEn !== undefined) {
    updates.titleEn = normalizeString(payload.titleEn);
  }

  if (payload.listeningUrl !== undefined) {
    updates.listeningUrl = normalizeOptionalString(payload.listeningUrl) ?? "";
  }

  if (payload.order !== undefined) {
    updates.order = normalizeOrder(payload.order);
  }

  if (payload.content !== undefined) {
    updates.content = ensureReadingContent(payload.content);
  }

  const readingRef = doc(firestoreDb, READING_COLLECTION, normalizedId);
  await updateDoc(readingRef, updates);

  const snapshot = await getDoc(readingRef);
  if (!snapshot.exists()) {
    throw new Error("Reading not found.");
  }

  const mapped = mapReadingDoc(
    snapshot.id,
    snapshot.data() as FirestoreReading,
  );

  if (!mapped) {
    throw new Error("Updated reading payload is invalid.");
  }

  return mapped;
}

async function deleteReadingInFirestore(id: string): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Reading id is required.");
  }

  await deleteDoc(doc(firestoreDb, READING_COLLECTION, normalizedId));
  return null;
}

export async function fetchAdminReadingData(
  params?: AdminReadingQueryParams,
  _accessToken?: string,
): Promise<IReading[]> {
  return fetchAdminReadingsFromFirestore(params);
}

export async function createAdminReadingData(
  payload: Partial<IReading>,
  _accessToken?: string,
): Promise<IReading> {
  return createReadingInFirestore(payload);
}

export async function updateAdminReadingData(
  id: string,
  payload: Partial<IReading>,
  _accessToken?: string,
): Promise<IReading> {
  return updateReadingInFirestore(id, payload);
}

export async function deleteAdminReadingData(
  id: string,
  _accessToken?: string,
): Promise<null> {
  return deleteReadingInFirestore(id);
}
