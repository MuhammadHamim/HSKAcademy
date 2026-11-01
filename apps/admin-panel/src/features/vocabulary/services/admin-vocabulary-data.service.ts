import type { IVocabulary } from "@repo/types";
import {
  VOCABULARY_LOOKUP_SCHEMA_VERSION,
  type VocabularyLookupChunk,
  type VocabularyLookupEntry,
  type VocabularyLookupManifest,
} from "@repo/types";
import {
  Timestamp,
  writeBatch,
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
const LOOKUP_META_COLLECTION = "vocabularyLookupIndexMeta";
const LOOKUP_GENERATION_COLLECTION = "vocabularyLookupIndexGenerations";
const MAX_LOOKUP_CHUNK_ENTRIES = 200;
const MAX_LOOKUP_CHUNK_BYTES = 700_000;
const MAX_CHUNK_WRITES_PER_BATCH = 400;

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

export type VocabularyExportSelection = {
  courseIds: string[];
  lessonIds: string[];
  vocabularyIds: string[];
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

function resolveReferenceId(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }

  if (value && typeof value === "object") {
    const id = (value as { _id?: unknown })._id;
    return typeof id === "string" ? id.trim() : "";
  }

  return "";
}

function toExportValue(value: unknown): unknown {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(toExportValue);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        toExportValue(nestedValue),
      ]),
    );
  }

  return value;
}

function hasExportSelection(
  courseId: string,
  lessonId: string,
  vocabularyId: string,
  selection: VocabularyExportSelection,
): boolean {
  return (
    selection.courseIds.includes(courseId) ||
    selection.lessonIds.includes(lessonId) ||
    selection.vocabularyIds.includes(vocabularyId)
  );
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

function createVocabularyLookupChunks(
  entries: VocabularyLookupEntry[],
  contentVersion: string,
): VocabularyLookupChunk[] {
  const chunks: VocabularyLookupChunk[] = [];
  let current: VocabularyLookupEntry[] = [];

  const pushCurrent = () => {
    if (!current.length) return;
    chunks.push({
      schemaVersion: VOCABULARY_LOOKUP_SCHEMA_VERSION,
      contentVersion,
      chunkIndex: chunks.length,
      entries: current,
    });
    current = [];
  };

  for (const entry of entries) {
    const candidate = [...current, entry];
    const candidateBytes = new TextEncoder().encode(
      JSON.stringify(candidate),
    ).length;
    if (candidateBytes > MAX_LOOKUP_CHUNK_BYTES && current.length === 0) {
      throw new Error(
        `Vocabulary term "${entry.term}" is too large to publish in the lookup index.`,
      );
    }
    if (
      current.length > 0 &&
      (candidate.length > MAX_LOOKUP_CHUNK_ENTRIES ||
        candidateBytes > MAX_LOOKUP_CHUNK_BYTES)
    ) {
      pushCurrent();
    }
    current.push(entry);
  }
  pushCurrent();
  return chunks;
}

/**
 * Rebuilds a compact lookup index from the current Firestore vocabulary
 * collection. This is intentionally a manual admin action, so learners don't
 * pay one Firestore read for every distinct word they click.
 */
export async function refreshAdminVocabularyLookupIndex(): Promise<{
  termCount: number;
  chunkCount: number;
  contentVersion: string;
}> {
  await ensureFirebaseAdminAccess();
  const source = await getDocs(
    collection(firestoreDb, VOCABULARY_COLLECTION),
  );
  const vocabulary = source.docs
    .map((item) => mapVocabularyDoc(item.id, item.data() as FirestoreVocabulary))
    .filter((item): item is IVocabulary => Boolean(item));

  if (!vocabulary.length) {
    throw new Error("No valid vocabulary entries were found to index.");
  }
  if (vocabulary.length !== source.size) {
    throw new Error(
      `Index refresh stopped: ${source.size - vocabulary.length} vocabulary document(s) do not match the current source format. Update the source mapper and index schema before publishing.`,
    );
  }

  const terms = new Map<string, Map<string, VocabularyLookupEntry["matches"][number]>>();
  for (const item of vocabulary) {
    const term = item.titleZh.replace(/\s+/g, "").trim();
    const meaning = item.titleEn.trim();
    if (!term || !meaning) continue;
    const matches = terms.get(term) ?? new Map();
    const key = `${item.pinyin.trim()}\u0000${meaning}`;
    matches.set(key, { pinyin: item.pinyin.trim(), meaning });
    terms.set(term, matches);
  }

  const entries = [...terms.entries()]
    .map(([term, matches]) => ({ term, matches: [...matches.values()] }))
    .sort((left, right) => left.term.localeCompare(right.term));
  const contentVersion = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const chunks = createVocabularyLookupChunks(entries, contentVersion);
  const generationRef = doc(
    collection(firestoreDb, LOOKUP_GENERATION_COLLECTION),
    contentVersion,
  );

  const generationMetadata = {
    schemaVersion: VOCABULARY_LOOKUP_SCHEMA_VERSION,
    contentVersion,
    chunkCount: chunks.length,
    entryCount: entries.length,
    updatedAt: new Date().toISOString(),
  };
  for (
    let batchStart = 0;
    batchStart < chunks.length;
    batchStart += MAX_CHUNK_WRITES_PER_BATCH
  ) {
    const batch = writeBatch(firestoreDb);
    if (batchStart === 0) batch.set(generationRef, generationMetadata);
    chunks
      .slice(batchStart, batchStart + MAX_CHUNK_WRITES_PER_BATCH)
      .forEach((chunk, offset) => {
        const index = batchStart + offset;
        batch.set(
          doc(
            collection(generationRef, "chunks"),
            String(index).padStart(4, "0"),
          ),
          chunk,
        );
      });
    await batch.commit();
  }

  const manifest: VocabularyLookupManifest = {
    schemaVersion: VOCABULARY_LOOKUP_SCHEMA_VERSION,
    contentVersion,
    chunkCount: chunks.length,
    entryCount: entries.length,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(
    doc(firestoreDb, LOOKUP_META_COLLECTION, "current"),
    manifest,
  );

  // Retain the active and previous generation so an already-open learner tab
  // can finish reading its old manifest while a refresh is being published.
  const generations = await getDocs(
    collection(firestoreDb, LOOKUP_GENERATION_COLLECTION),
  );
  const staleGenerations = generations.docs
    .filter((item) => item.id !== contentVersion)
    .sort((left, right) =>
      String(right.data().updatedAt ?? "").localeCompare(
        String(left.data().updatedAt ?? ""),
      ),
    )
    .slice(1);
  for (const stale of staleGenerations) {
    const staleChunks = await getDocs(collection(stale.ref, "chunks"));
    const deleteBatch = writeBatch(firestoreDb);
    staleChunks.docs.forEach((item) => deleteBatch.delete(item.ref));
    deleteBatch.delete(stale.ref);
    await deleteBatch.commit();
  }

  return {
    termCount: entries.length,
    chunkCount: chunks.length,
    contentVersion,
  };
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

export async function exportAdminVocabularyJson(
  selection: VocabularyExportSelection,
  _accessToken?: string,
): Promise<unknown[]> {
  await ensureFirebaseAdminAccess();

  const [vocabularySnapshot, lessonsSnapshot, coursesSnapshot] =
    await Promise.all([
      getDocs(collection(firestoreDb, VOCABULARY_COLLECTION)),
      getDocs(collection(firestoreDb, "lessons")),
      getDocs(collection(firestoreDb, "courses")),
    ]);

  const lessons = new Map(
    lessonsSnapshot.docs.map((lesson) => [lesson.id, lesson.data()]),
  );
  const courses = new Map(
    coursesSnapshot.docs.map((course) => [course.id, course.data()]),
  );

  return vocabularySnapshot.docs
    .filter((vocabulary) => {
      const data = vocabulary.data();
      const courseId = resolveReferenceId(data.course);
      const lessonId = resolveReferenceId(data.lesson);

      return hasExportSelection(
        courseId,
        lessonId,
        vocabulary.id,
        selection,
      );
    })
    .sort((left, right) => {
      const leftData = left.data();
      const rightData = right.data();
      const leftLesson = lessons.get(resolveReferenceId(leftData.lesson));
      const rightLesson = lessons.get(resolveReferenceId(rightData.lesson));
      const leftOrder = Number(leftLesson?.order ?? 0);
      const rightOrder = Number(rightLesson?.order ?? 0);

      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder;
      }

      return Number(leftData.order ?? 0) - Number(rightData.order ?? 0);
    })
    .map((vocabulary) => {
      const rawVocabulary = toExportValue(vocabulary.data()) as Record<
        string,
        unknown
      >;
      const lessonId = resolveReferenceId(rawVocabulary.lesson);
      const courseId = resolveReferenceId(rawVocabulary.course);
      const lesson = lessons.get(lessonId);
      const course = courses.get(courseId);
      const existingHskLevel = rawVocabulary.hskLevel;

      if (
        existingHskLevel !== undefined &&
        existingHskLevel !== null &&
        existingHskLevel !== ""
      ) {
        return rawVocabulary;
      }

      const lessonHskLevel = lesson?.hskLevel;
      const courseHskLevel = course?.level;
      const derivedHskLevel =
        Number.isInteger(lessonHskLevel) && Number(lessonHskLevel) > 0
          ? Number(lessonHskLevel)
          : Number.isInteger(courseHskLevel) && Number(courseHskLevel) > 0
            ? Number(courseHskLevel)
            : null;

      return derivedHskLevel
        ? { ...rawVocabulary, hskLevel: derivedHskLevel }
        : rawVocabulary;
    });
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
