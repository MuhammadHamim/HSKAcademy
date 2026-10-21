import type { IGrammar, IGrammarExample } from "@repo/types";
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

const GRAMMAR_COLLECTION = "grammar";
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 3000;

type AdminGrammarQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

type FirestoreGrammarExample = {
  textZh?: unknown;
  textPinyin?: unknown;
  textEn?: unknown;
  textAudio?: unknown;
  order?: unknown;
};

type FirestoreGrammar = {
  course?: unknown;
  lesson?: unknown;
  reading?: unknown;
  title?: unknown;
  order?: unknown;
  explanation?: unknown;
  structure?: unknown;
  examples?: unknown;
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

function normalizeGrammarExamples(value: unknown): IGrammarExample[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const examples: IGrammarExample[] = [];

  for (const [index, rawItem] of value.entries()) {
    if (!rawItem || typeof rawItem !== "object") {
      continue;
    }

    const item = rawItem as FirestoreGrammarExample;
    const textZh = normalizeString(item.textZh);
    const textEn = normalizeString(item.textEn);

    if (!textZh || !textEn) {
      continue;
    }

    examples.push({
      textZh,
      textPinyin: normalizeString(item.textPinyin),
      textEn,
      ...(normalizeOptionalString(item.textAudio)
        ? { textAudio: normalizeString(item.textAudio) }
        : {}),
      order: normalizeOrder(item.order ?? index + 1),
    });
  }

  return examples;
}

function ensureGrammarExamples(value: unknown): IGrammarExample[] {
  const examples = normalizeGrammarExamples(value);
  if (examples.length < 1) {
    throw new Error("Grammar examples must include at least one valid row.");
  }

  return examples;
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

function ensureGrammarPayload(payload: Partial<IGrammar>): {
  course: string;
  lesson: string;
  reading?: string;
  title: string;
  order: number;
  explanation: string;
  structure: string;
  examples: IGrammarExample[];
} {
  const course = normalizeString(payload.course);
  const lesson = normalizeString(payload.lesson);
  const reading = normalizeOptionalString(payload.reading);
  const title = normalizeString(payload.title);
  const explanation = normalizeString(payload.explanation);
  const structure = normalizeString(payload.structure);
  const examples = ensureGrammarExamples(payload.examples);

  if (!course || !lesson || !title || !explanation || !structure) {
    throw new Error(
      "Grammar payload is missing required fields (course, lesson, title, explanation, structure).",
    );
  }

  return {
    course,
    lesson,
    ...(reading ? { reading } : {}),
    title,
    order: normalizeOrder(payload.order),
    explanation,
    structure,
    examples,
  };
}

function mapGrammarDoc(docId: string, raw: FirestoreGrammar): IGrammar | null {
  const nowIso = new Date().toISOString();

  const course = normalizeString(raw.course);
  const lesson = normalizeString(raw.lesson);
  const title = normalizeString(raw.title);
  const explanation = normalizeString(raw.explanation);
  const structure = normalizeString(raw.structure);
  const examples = normalizeGrammarExamples(raw.examples);

  if (!docId || !course || !lesson || !title || !explanation || !structure) {
    return null;
  }

  if (examples.length < 1) {
    return null;
  }

  return {
    _id: docId,
    course,
    lesson,
    ...(normalizeOptionalString(raw.reading)
      ? { reading: normalizeString(raw.reading) }
      : {}),
    title,
    order: normalizeOrder(raw.order),
    explanation,
    structure,
    examples,
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

function matchesGrammarFilters(
  item: IGrammar,
  params?: AdminGrammarQueryParams,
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
    item.title,
    item.structure,
    item.explanation,
    String(item.order),
    ...item.examples.map((example) => `${example.textZh} ${example.textEn}`),
  ]
    .join("\n")
    .toLowerCase();

  return haystack.includes(search);
}

async function fetchAdminGrammarFromFirestore(
  params?: AdminGrammarQueryParams,
): Promise<IGrammar[]> {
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
      query(collection(firestoreDb, GRAMMAR_COLLECTION), ...constraints),
    );
  } catch (error) {
    if (constraints.length > 0 && isMissingIndexFirestoreError(error)) {
      snapshot = await getDocs(
        query(collection(firestoreDb, GRAMMAR_COLLECTION)),
      );
    } else {
      throw error;
    }
  }

  const mapped: IGrammar[] = [];

  for (const item of snapshot.docs) {
    const normalized = mapGrammarDoc(item.id, item.data() as FirestoreGrammar);
    if (normalized && matchesGrammarFilters(normalized, params)) {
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

async function createGrammarInFirestore(
  payload: Partial<IGrammar>,
): Promise<IGrammar> {
  await ensureFirebaseAdminAccess();

  const normalized = ensureGrammarPayload(payload);
  const nowIso = new Date().toISOString();

  const grammarRef = doc(collection(firestoreDb, GRAMMAR_COLLECTION));

  await setDoc(grammarRef, {
    ...normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    _id: grammarRef.id,
    ...normalized,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

async function updateGrammarInFirestore(
  id: string,
  payload: Partial<IGrammar>,
): Promise<IGrammar> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Grammar id is required.");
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
    updates.reading = normalizeOptionalString(payload.reading) ?? "";
  }

  if (payload.title !== undefined) {
    const title = normalizeString(payload.title);
    if (!title) {
      throw new Error("title is required.");
    }

    updates.title = title;
  }

  if (payload.order !== undefined) {
    updates.order = normalizeOrder(payload.order);
  }

  if (payload.explanation !== undefined) {
    const explanation = normalizeString(payload.explanation);
    if (!explanation) {
      throw new Error("explanation is required.");
    }

    updates.explanation = explanation;
  }

  if (payload.structure !== undefined) {
    const structure = normalizeString(payload.structure);
    if (!structure) {
      throw new Error("structure is required.");
    }

    updates.structure = structure;
  }

  if (payload.examples !== undefined) {
    updates.examples = ensureGrammarExamples(payload.examples);
  }

  const grammarRef = doc(firestoreDb, GRAMMAR_COLLECTION, normalizedId);
  await updateDoc(grammarRef, updates);

  const snapshot = await getDoc(grammarRef);
  if (!snapshot.exists()) {
    throw new Error("Grammar not found.");
  }

  const mapped = mapGrammarDoc(
    snapshot.id,
    snapshot.data() as FirestoreGrammar,
  );

  if (!mapped) {
    throw new Error("Updated grammar payload is invalid.");
  }

  return mapped;
}

async function deleteGrammarInFirestore(id: string): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedId = normalizeString(id);
  if (!normalizedId) {
    throw new Error("Grammar id is required.");
  }

  await deleteDoc(doc(firestoreDb, GRAMMAR_COLLECTION, normalizedId));
  return null;
}

export async function fetchAdminGrammarData(
  params?: AdminGrammarQueryParams,
  _accessToken?: string,
): Promise<IGrammar[]> {
  return fetchAdminGrammarFromFirestore(params);
}

export async function createAdminGrammarData(
  payload: Partial<IGrammar>,
  _accessToken?: string,
): Promise<IGrammar> {
  const result = await createGrammarInFirestore(payload);
  await recordManagerActivity({
    action: "create",
    resource: "grammar",
    resourceId: result._id,
  });
  return result;
}

export async function updateAdminGrammarData(
  id: string,
  payload: Partial<IGrammar>,
  _accessToken?: string,
): Promise<IGrammar> {
  const result = await updateGrammarInFirestore(id, payload);
  await recordManagerActivity({
    action: "update",
    resource: "grammar",
    resourceId: id,
  });
  return result;
}

export async function deleteAdminGrammarData(
  id: string,
  _accessToken?: string,
): Promise<null> {
  const result = await deleteGrammarInFirestore(id);
  await recordManagerActivity({
    action: "delete",
    resource: "grammar",
    resourceId: id,
  });
  return result;
}
