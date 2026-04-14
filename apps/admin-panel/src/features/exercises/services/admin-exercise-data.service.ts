import {
  EXERCISE_SECTIONS,
  EXERCISE_TYPES,
  type ExerciseSection,
  type ExerciseType,
  type IAdminExercise,
} from "@repo/types";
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

const EXERCISE_COLLECTION = "exercises";
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 3000;

type AdminExerciseQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

type FirestoreExercise = Record<string, unknown> & {
  course?: unknown;
  lesson?: unknown;
  type?: unknown;
  section?: unknown;
  title?: unknown;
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

function normalizeExerciseType(value: unknown): ExerciseType | null {
  const normalized = normalizeString(value);
  if ((EXERCISE_TYPES as readonly string[]).includes(normalized)) {
    return normalized as ExerciseType;
  }

  return null;
}

function normalizeExerciseSection(
  value: unknown,
  type: ExerciseType,
): ExerciseSection {
  const normalized = normalizeString(value).toLowerCase();

  if (normalized === "listening") {
    return "Listening";
  }

  if (normalized === "reading") {
    return "Reading";
  }

  if (normalized === "writing") {
    return "Writing";
  }

  if (type.startsWith("listen-")) {
    return "Listening";
  }

  if (type.startsWith("read-") || type === "choose-right-answers") {
    return "Reading";
  }

  return "Writing";
}

function normalizeExerciseTitle(
  value: unknown,
): { zh: string; en: string } | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const raw = value as Record<string, unknown>;
  const zh = normalizeString(raw.zh);
  const en = normalizeString(raw.en);

  if (!zh && !en) {
    return null;
  }

  return {
    zh: zh || en,
    en: en || zh,
  };
}

function removeSystemFields(
  value: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...value };

  delete next._id;
  delete next.createdAt;
  delete next.updatedAt;

  return next;
}

function stripUndefinedDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      .map((item) => stripUndefinedDeep(item))
      .filter((item) => item !== undefined);
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const output: Record<string, unknown> = {};

  for (const [key, nested] of Object.entries(
    value as Record<string, unknown>,
  )) {
    const normalized = stripUndefinedDeep(nested);
    if (normalized !== undefined) {
      output[key] = normalized;
    }
  }

  return output;
}

function ensureExercisePayload(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const normalized = removeSystemFields(payload);

  const course = normalizeString(normalized.course);
  const lesson = normalizeString(normalized.lesson);
  const type = normalizeExerciseType(normalized.type);
  const title = normalizeExerciseTitle(normalized.title);

  if (!course || !lesson || !type || !title) {
    throw new Error(
      "Exercise payload is missing required fields (course, lesson, type, title).",
    );
  }

  const section = normalizeExerciseSection(normalized.section, type);
  if (!(EXERCISE_SECTIONS as readonly string[]).includes(section)) {
    throw new Error("Exercise section is invalid.");
  }

  return {
    ...normalized,
    course,
    lesson,
    type,
    section,
    title,
    order: normalizeOrder(normalized.order),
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

function mapExerciseDoc(
  docId: string,
  raw: FirestoreExercise,
): IAdminExercise | null {
  const nowIso = new Date().toISOString();

  const course = normalizeString(raw.course);
  const lesson = normalizeString(raw.lesson);
  const type = normalizeExerciseType(raw.type);
  const title = normalizeExerciseTitle(raw.title);

  if (!docId || !course || !lesson || !type || !title) {
    return null;
  }

  const payload = removeSystemFields(raw);
  delete payload.course;
  delete payload.lesson;
  delete payload.type;
  delete payload.section;
  delete payload.title;
  delete payload.order;

  return {
    ...(payload as Record<string, unknown>),
    _id: docId,
    course,
    lesson,
    type,
    section: normalizeExerciseSection(raw.section, type),
    title,
    order: normalizeOrder(raw.order),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  } as IAdminExercise;
}

function matchesExerciseFilters(
  item: IAdminExercise,
  params?: AdminExerciseQueryParams,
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
    item.title.en,
    item.title.zh,
    item.type,
    item.section,
    String(item.order),
  ]
    .join("\n")
    .toLowerCase();

  return haystack.includes(search);
}

async function fetchAdminExercisesFromFirestore(
  params?: AdminExerciseQueryParams,
): Promise<IAdminExercise[]> {
  await ensureFirebaseAdminAccess();

  const snapshot = await getDocs(
    query(collection(firestoreDb, EXERCISE_COLLECTION)),
  );

  const mapped: IAdminExercise[] = [];

  for (const item of snapshot.docs) {
    const normalized = mapExerciseDoc(
      item.id,
      item.data() as FirestoreExercise,
    );
    if (normalized && matchesExerciseFilters(normalized, params)) {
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

async function createExerciseInFirestore(
  payload: Record<string, unknown>,
): Promise<IAdminExercise> {
  await ensureFirebaseAdminAccess();

  const normalized = ensureExercisePayload(payload);
  const nowIso = new Date().toISOString();

  const exerciseRef = doc(collection(firestoreDb, EXERCISE_COLLECTION));

  await setDoc(exerciseRef, {
    ...(stripUndefinedDeep(normalized) as Record<string, unknown>),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    ...(normalized as Record<string, unknown>),
    _id: exerciseRef.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  } as IAdminExercise;
}

async function updateExerciseInFirestore(
  id: string,
  payload: Record<string, unknown>,
): Promise<IAdminExercise> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Exercise id is required.");
  }

  const sanitized = removeSystemFields(payload);

  if (sanitized.type !== undefined) {
    const type = normalizeExerciseType(sanitized.type);
    if (!type) {
      throw new Error("Exercise type is invalid.");
    }

    sanitized.type = type;
  }

  if (sanitized.section !== undefined || sanitized.type !== undefined) {
    const resolvedType = normalizeExerciseType(sanitized.type);
    if (resolvedType) {
      sanitized.section = normalizeExerciseSection(
        sanitized.section,
        resolvedType,
      );
    }
  }

  if (sanitized.title !== undefined) {
    const title = normalizeExerciseTitle(sanitized.title);
    if (!title) {
      throw new Error("Exercise title is invalid.");
    }

    sanitized.title = title;
  }

  if (sanitized.order !== undefined) {
    sanitized.order = normalizeOrder(sanitized.order);
  }

  const exerciseRef = doc(firestoreDb, EXERCISE_COLLECTION, normalizedId);

  await updateDoc(exerciseRef, {
    ...(stripUndefinedDeep(sanitized) as Record<string, unknown>),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(exerciseRef);
  if (!snapshot.exists()) {
    throw new Error("Exercise not found.");
  }

  const mapped = mapExerciseDoc(
    snapshot.id,
    snapshot.data() as FirestoreExercise,
  );

  if (!mapped) {
    throw new Error("Updated exercise payload is invalid.");
  }

  return mapped;
}

async function deleteExerciseInFirestore(id: string): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Exercise id is required.");
  }

  await deleteDoc(doc(firestoreDb, EXERCISE_COLLECTION, normalizedId));
  return null;
}

export async function fetchAdminExerciseData(
  params?: AdminExerciseQueryParams,
  _accessToken?: string,
): Promise<IAdminExercise[]> {
  return fetchAdminExercisesFromFirestore(params);
}

export async function createAdminExerciseData(
  payload: Record<string, unknown>,
  _accessToken?: string,
): Promise<IAdminExercise> {
  return createExerciseInFirestore(payload);
}

export async function updateAdminExerciseData(
  id: string,
  payload: Record<string, unknown>,
  _accessToken?: string,
): Promise<IAdminExercise> {
  return updateExerciseInFirestore(id, payload);
}

export async function deleteAdminExerciseData(
  id: string,
  _accessToken?: string,
): Promise<null> {
  return deleteExerciseInFirestore(id);
}
