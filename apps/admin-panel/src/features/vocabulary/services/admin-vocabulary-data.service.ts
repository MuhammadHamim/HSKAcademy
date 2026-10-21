import type { IVocabulary } from "@repo/types";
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
  where,
} from "firebase/firestore";
import { ensureFirebaseAdminAccess } from "@/lib/firebase/admin-access";
import { firestoreDb } from "@/lib/firebase/client";
import { recordManagerActivity } from "@/lib/firebase/manager-activity";

const VOCABULARY_COLLECTION = "vocabularies";
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 3000;

type AdminVocabularyQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

type FirestoreVocabulary = {
  course?: unknown;
  lesson?: unknown;
  reading?: unknown;
  titleZh?: unknown;
  pinyin?: unknown;
  titleEn?: unknown;
  partsOfSpeech?: unknown;
  audioUrl?: unknown;
  order?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeInteger(value: unknown): number | null {
  const numeric =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) {
    return null;
  }

  return numeric;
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

function normalizeOptionalString(value: unknown): string | undefined {
  const normalized = normalizeString(value);
  return normalized.length > 0 ? normalized : undefined;
}

function isMissingIndexFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const code = (error as { code?: unknown }).code;
  const message =
    (error as { message?: unknown }).message ??
    (error as { toString?: () => string }).toString?.();

  if (typeof message !== "string") {
    return false;
  }

  const normalized = message.toLowerCase();
  const hasIndexHint =
    normalized.includes("requires an index") ||
    normalized.includes("create it here");

  return code === "failed-precondition" && hasIndexHint;
}

function ensureVocabularyPayload(payload: Partial<IVocabulary>): {
  course: string;
  lesson: string;
  reading?: string;
  titleZh: string;
  pinyin: string;
  titleEn: string;
  partsOfSpeech: string;
  audioUrl?: string;
  order: number;
} {
  const course = normalizeString(payload.course);
  const lesson = normalizeString(payload.lesson);
  const reading = normalizeOptionalString(payload.reading);
  const titleZh = normalizeString(payload.titleZh);
  const pinyin = normalizeString(payload.pinyin);
  const titleEn = normalizeString(payload.titleEn);
  const partsOfSpeech = normalizeString(payload.partsOfSpeech);
  const audioUrl = normalizeOptionalString(payload.audioUrl);

  if (!course || !lesson || !titleZh || !titleEn || !partsOfSpeech) {
    throw new Error(
      "Vocabulary payload is missing required fields (course, lesson, titleZh, titleEn, partsOfSpeech).",
    );
  }

  return {
    course,
    lesson,
    ...(reading ? { reading } : {}),
    titleZh,
    pinyin,
    titleEn,
    partsOfSpeech,
    ...(audioUrl ? { audioUrl } : {}),
    order: normalizeOrder(payload.order),
  };
}

function mapVocabularyDoc(
  docId: string,
  raw: FirestoreVocabulary,
): IVocabulary | null {
  const nowIso = new Date().toISOString();

  const course = normalizeString(raw.course);
  const lesson = normalizeString(raw.lesson);
  const titleZh = normalizeString(raw.titleZh);
  const titleEn = normalizeString(raw.titleEn);
  const partsOfSpeech = normalizeString(raw.partsOfSpeech);

  if (!docId || !course || !lesson || !titleZh || !titleEn || !partsOfSpeech) {
    return null;
  }

  return {
    _id: docId,
    course,
    lesson,
    ...(normalizeOptionalString(raw.reading)
      ? { reading: normalizeString(raw.reading) }
      : {}),
    titleZh,
    pinyin: normalizeString(raw.pinyin),
    titleEn,
    partsOfSpeech,
    ...(normalizeOptionalString(raw.audioUrl)
      ? { audioUrl: normalizeString(raw.audioUrl) }
      : {}),
    order: normalizeOrder(raw.order),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

function matchesVocabularyFilters(
  item: IVocabulary,
  params?: AdminVocabularyQueryParams,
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
    item.pinyin,
    item.partsOfSpeech,
    String(item.order),
  ]
    .join("\n")
    .toLowerCase();

  return haystack.includes(search);
}

async function fetchAdminVocabularyFromFirestore(
  params?: AdminVocabularyQueryParams,
): Promise<IVocabulary[]> {
  await ensureFirebaseAdminAccess();

  const courseFilter = normalizeString(params?.course);
  const lessonFilter = normalizeString(params?.lesson);
  const constraints = [
    ...(courseFilter ? [where("course", "==", courseFilter)] : []),
    ...(lessonFilter ? [where("lesson", "==", lessonFilter)] : []),
  ];

  let snapshot;

  try {
    snapshot = await getDocs(
      query(collection(firestoreDb, VOCABULARY_COLLECTION), ...constraints),
    );
  } catch (error) {
    if (constraints.length > 0 && isMissingIndexFirestoreError(error)) {
      snapshot = await getDocs(
        query(collection(firestoreDb, VOCABULARY_COLLECTION)),
      );
    } else {
      throw error;
    }
  }

  const mapped: IVocabulary[] = [];

  for (const item of snapshot.docs) {
    const normalized = mapVocabularyDoc(
      item.id,
      item.data() as FirestoreVocabulary,
    );
    if (normalized && matchesVocabularyFilters(normalized, params)) {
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

async function createVocabularyInFirestore(
  payload: Partial<IVocabulary>,
): Promise<IVocabulary> {
  await ensureFirebaseAdminAccess();

  const normalized = ensureVocabularyPayload(payload);
  const nowIso = new Date().toISOString();

  const vocabularyRef = doc(collection(firestoreDb, VOCABULARY_COLLECTION));

  await setDoc(vocabularyRef, {
    ...normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    _id: vocabularyRef.id,
    ...normalized,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

async function updateVocabularyInFirestore(
  id: string,
  payload: Partial<IVocabulary>,
): Promise<IVocabulary> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Vocabulary id is required.");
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

  if (payload.reading !== undefined) {
    const reading = normalizeOptionalString(payload.reading);
    if (reading) {
      updates.reading = reading;
    } else {
      updates.reading = "";
    }
  }

  if (payload.titleZh !== undefined) {
    const titleZh = normalizeString(payload.titleZh);
    if (!titleZh) {
      throw new Error("titleZh is required.");
    }

    updates.titleZh = titleZh;
  }

  if (payload.pinyin !== undefined) {
    updates.pinyin = normalizeString(payload.pinyin);
  }

  if (payload.titleEn !== undefined) {
    const titleEn = normalizeString(payload.titleEn);
    if (!titleEn) {
      throw new Error("titleEn is required.");
    }

    updates.titleEn = titleEn;
  }

  if (payload.partsOfSpeech !== undefined) {
    const partsOfSpeech = normalizeString(payload.partsOfSpeech);
    if (!partsOfSpeech) {
      throw new Error("partsOfSpeech is required.");
    }

    updates.partsOfSpeech = partsOfSpeech;
  }

  if (payload.audioUrl !== undefined) {
    updates.audioUrl = normalizeOptionalString(payload.audioUrl) ?? "";
  }

  if (payload.order !== undefined) {
    updates.order = normalizeOrder(payload.order);
  }

  const vocabularyRef = doc(firestoreDb, VOCABULARY_COLLECTION, normalizedId);
  await updateDoc(vocabularyRef, updates);

  const snapshot = await getDoc(vocabularyRef);
  if (!snapshot.exists()) {
    throw new Error("Vocabulary not found.");
  }

  const mapped = mapVocabularyDoc(
    snapshot.id,
    snapshot.data() as FirestoreVocabulary,
  );

  if (!mapped) {
    throw new Error("Updated vocabulary payload is invalid.");
  }

  return mapped;
}

async function deleteVocabularyInFirestore(id: string): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Vocabulary id is required.");
  }

  await deleteDoc(doc(firestoreDb, VOCABULARY_COLLECTION, normalizedId));
  return null;
}

export async function fetchAdminVocabularyData(
  params?: AdminVocabularyQueryParams,
  _accessToken?: string,
): Promise<IVocabulary[]> {
  return fetchAdminVocabularyFromFirestore(params);
}

export async function createAdminVocabularyData(
  payload: Partial<IVocabulary>,
  _accessToken?: string,
): Promise<IVocabulary> {
  const result = await createVocabularyInFirestore(payload);
  await recordManagerActivity({
    action: "create",
    resource: "vocabulary",
    resourceId: result._id,
  });
  return result;
}

export async function updateAdminVocabularyData(
  id: string,
  payload: Partial<IVocabulary>,
  _accessToken?: string,
): Promise<IVocabulary> {
  const result = await updateVocabularyInFirestore(id, payload);
  await recordManagerActivity({
    action: "update",
    resource: "vocabulary",
    resourceId: id,
  });
  return result;
}

export async function deleteAdminVocabularyData(
  id: string,
  _accessToken?: string,
): Promise<null> {
  const result = await deleteVocabularyInFirestore(id);
  await recordManagerActivity({
    action: "delete",
    resource: "vocabulary",
    resourceId: id,
  });
  return result;
}
