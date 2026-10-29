import type { ICourse } from "@repo/types";
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { ensureFirebaseAdminAccess } from "@/lib/firebase/admin-access";
import { firestoreDb } from "@/lib/firebase/client";
import { recordManagerActivity } from "@/lib/firebase/manager-activity";

const COURSE_COLLECTION = "courses";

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

function normalizeLevel(value: unknown): number | null {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 1 || parsed > 9) {
    return null;
  }

  return parsed;
}

function normalizeOrder(value: unknown): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 0) {
    return 0;
  }

  return parsed;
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

function ensureCoursePayload(payload: Partial<ICourse>): {
  name: string;
  slug: string;
  level: number;
  version: "HSK2.0" | "HSK3.0";
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  description: string;
  order: number;
  isPublished: boolean;
} {
  const name = normalizeString(payload.name);
  const slug = normalizeString(payload.slug).toLowerCase();
  const level = normalizeLevel(payload.level);
  const titleZh = normalizeString(payload.titleZh);
  const titleEn = normalizeString(payload.titleEn);
  const titlePinyin = normalizeString(payload.titlePinyin) || titleZh;
  const description = normalizeString(payload.description);

  if (!name || !slug || level === null || !titleZh || !titleEn) {
    throw new Error(
      "Course payload is missing required fields (name, slug, level, titleZh, titleEn).",
    );
  }

  return {
    name,
    slug,
    level,
    version: payload.version === "HSK3.0" ? "HSK3.0" : "HSK2.0",
    titleZh,
    titleEn,
    titlePinyin,
    description,
    order: normalizeOrder(payload.order),
    isPublished: normalizeBoolean(payload.isPublished, false),
  };
}

function mapCourseDoc(docId: string, raw: FirestoreCourse): ICourse | null {
  const nowIso = new Date().toISOString();

  const name = normalizeString(raw.name);
  const slug = normalizeString(raw.slug).toLowerCase();
  const level = normalizeLevel(raw.level);
  const titleZh = normalizeString(raw.titleZh);
  const titleEn = normalizeString(raw.titleEn);

  if (!docId || !name || !slug || level === null || !titleZh || !titleEn) {
    return null;
  }

  return {
    _id: docId,
    name,
    slug,
    level,
    version: raw.version === "HSK3.0" ? "HSK3.0" : "HSK2.0",
    titleZh,
    titleEn,
    titlePinyin: normalizeString(raw.titlePinyin) || titleZh,
    description: normalizeString(raw.description),
    isPublished: normalizeBoolean(raw.isPublished, false),
    order: normalizeOrder(raw.order),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

async function fetchAdminCoursesFromFirestore(): Promise<ICourse[]> {
  await ensureFirebaseAdminAccess();

  const snapshot = await getDocs(
    query(collection(firestoreDb, COURSE_COLLECTION), orderBy("order", "asc")),
  );

  const items: ICourse[] = [];
  for (const item of snapshot.docs) {
    const mapped = mapCourseDoc(item.id, item.data() as FirestoreCourse);
    if (mapped) {
      items.push(mapped);
    }
  }

  return items;
}

async function createCourseInFirestore(
  payload: Partial<ICourse>,
): Promise<ICourse> {
  await ensureFirebaseAdminAccess();
  const normalized = ensureCoursePayload(payload);
  const nowIso = new Date().toISOString();

  const docRef = await addDoc(collection(firestoreDb, COURSE_COLLECTION), {
    ...normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    _id: docRef.id,
    ...normalized,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

async function updateCourseInFirestore(
  id: string,
  payload: Partial<ICourse>,
): Promise<ICourse> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Course id is required.");
  }

  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (payload.name !== undefined) {
    updates.name = normalizeString(payload.name);
  }

  if (payload.slug !== undefined) {
    updates.slug = normalizeString(payload.slug).toLowerCase();
  }

  if (payload.level !== undefined) {
    const level = normalizeLevel(payload.level);
    if (level === null) {
      throw new Error("Course level must be an integer between 1 and 9.");
    }

    updates.level = level;
  }

  if (payload.version !== undefined) {
    if (payload.version !== "HSK2.0" && payload.version !== "HSK3.0") {
      throw new Error("Course version must be HSK2.0 or HSK3.0.");
    }
    updates.version = payload.version;
  }

  if (payload.titleZh !== undefined) {
    updates.titleZh = normalizeString(payload.titleZh);
  }

  if (payload.titleEn !== undefined) {
    updates.titleEn = normalizeString(payload.titleEn);
  }

  if (payload.titlePinyin !== undefined) {
    updates.titlePinyin = normalizeString(payload.titlePinyin);
  }

  if (payload.description !== undefined) {
    updates.description = normalizeString(payload.description);
  }

  if (payload.order !== undefined) {
    updates.order = normalizeOrder(payload.order);
  }

  if (payload.isPublished !== undefined) {
    updates.isPublished = Boolean(payload.isPublished);
  }

  const courseRef = doc(firestoreDb, COURSE_COLLECTION, normalizedId);
  await updateDoc(courseRef, updates);

  const snapshot = await getDoc(courseRef);
  if (!snapshot.exists()) {
    throw new Error("Course not found.");
  }

  const mapped = mapCourseDoc(snapshot.id, snapshot.data() as FirestoreCourse);
  if (!mapped) {
    throw new Error("Updated course payload is invalid.");
  }

  return mapped;
}

async function toggleCoursePublishInFirestore(id: string): Promise<ICourse> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Course id is required.");
  }

  const courseRef = doc(firestoreDb, COURSE_COLLECTION, normalizedId);
  const snapshot = await getDoc(courseRef);
  if (!snapshot.exists()) {
    throw new Error("Course not found.");
  }

  const mapped = mapCourseDoc(snapshot.id, snapshot.data() as FirestoreCourse);
  if (!mapped) {
    throw new Error("Course payload is invalid.");
  }

  await updateDoc(courseRef, {
    isPublished: !mapped.isPublished,
    updatedAt: serverTimestamp(),
  });

  return {
    ...mapped,
    isPublished: !mapped.isPublished,
    updatedAt: new Date().toISOString(),
  };
}

async function deleteCourseInFirestore(id: string): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Course id is required.");
  }

  await deleteDoc(doc(firestoreDb, COURSE_COLLECTION, normalizedId));
  return null;
}

export async function fetchAdminCoursesData(): Promise<ICourse[]> {
  return fetchAdminCoursesFromFirestore();
}

export async function createAdminCourseData(
  payload: Partial<ICourse>,
  _accessToken?: string,
): Promise<ICourse> {
  const result = await createCourseInFirestore(payload);
  await recordManagerActivity({
    action: "create",
    resource: "course",
    resourceId: result._id,
  });
  return result;
}

export async function updateAdminCourseData(
  id: string,
  payload: Partial<ICourse>,
  _accessToken?: string,
): Promise<ICourse> {
  const result = await updateCourseInFirestore(id, payload);
  await recordManagerActivity({
    action: "update",
    resource: "course",
    resourceId: id,
  });
  return result;
}

export async function toggleAdminCoursePublishData(
  id: string,
  _accessToken?: string,
): Promise<ICourse> {
  const result = await toggleCoursePublishInFirestore(id);
  await recordManagerActivity({
    action: "publish",
    resource: "course",
    resourceId: id,
  });
  return result;
}

export async function deleteAdminCourseData(
  id: string,
  _accessToken?: string,
): Promise<null> {
  const result = await deleteCourseInFirestore(id);
  await recordManagerActivity({
    action: "delete",
    resource: "course",
    resourceId: id,
  });
  return result;
}
