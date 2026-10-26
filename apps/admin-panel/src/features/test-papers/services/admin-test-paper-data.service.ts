import type {
  ExerciseSection,
  ExerciseType,
  IAdminExercise,
} from "@repo/types";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { ensureFirebaseAdminAccess } from "@/lib/firebase/admin-access";
import { firestoreDb } from "@/lib/firebase/client";

const TEST_PAPER_COLLECTION = "testPapers";

type TestPaperRow = IAdminExercise & { course: string; testPaper: string };
export type IAdminTestPaper = {
  _id: string;
  course: string;
  slug: string;
  titleZh: string;
  titleEn: string;
  audioUrls: string[];
  isPublished: boolean;
  items: TestPaperRow[];
  createdAt: string;
  updatedAt: string;
};

type RawRecord = Record<string, unknown>;

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function testPaperSlugFromTitle(
  titleEn: string,
  titleZh: string,
): string {
  const source = titleEn.trim() || titleZh.trim();
  const asciiSlug = source
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return asciiSlug || encodeURIComponent(source);
}

function normalizedTitle(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function booleanValue(value: unknown): boolean {
  return value === true || value === "true";
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ).slice(0, 5);
}

function timestampValue(value: unknown, fallback: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value)))
    return new Date(value).toISOString();
  return fallback;
}

function normalizeRow(
  raw: RawRecord,
  paperId: string,
  courseId: string,
  fallbackOrder: number,
): TestPaperRow | null {
  const type = stringValue(raw.type) as ExerciseType;
  const section = stringValue(raw.section) as ExerciseSection;
  const title = (
    raw.title && typeof raw.title === "object" ? raw.title : {}
  ) as RawRecord;
  const titleZh = stringValue(title.zh) || stringValue(raw.titleZh);
  const titleEn = stringValue(title.en) || stringValue(raw.titleEn);
  if (!type || !section || (!titleZh && !titleEn)) return null;

  const item = { ...raw };
  delete item.course;
  delete item.testPaper;
  delete item.title;
  delete item.section;
  delete item.type;
  delete item.order;
  delete item.createdAt;
  delete item.updatedAt;

  return {
    ...(item as Record<string, unknown>),
    _id: stringValue(raw._id) || `${paperId}-${fallbackOrder}`,
    course: courseId,
    testPaper: paperId,
    type,
    section,
    title: { zh: titleZh || titleEn, en: titleEn || titleZh },
    order: Number.isFinite(Number(raw.order))
      ? Number(raw.order)
      : fallbackOrder,
    createdAt: timestampValue(raw.createdAt, new Date(0).toISOString()),
    updatedAt: timestampValue(raw.updatedAt, new Date(0).toISOString()),
  } as TestPaperRow;
}

function mapPaper(id: string, raw: RawRecord): IAdminTestPaper | null {
  const course = stringValue(raw.course);
  const titleZh = stringValue(raw.titleZh);
  const titleEn = stringValue(raw.titleEn);
  if (!id || !course || (!titleZh && !titleEn)) return null;
  const now = new Date().toISOString();
  const items = Array.isArray(raw.items)
    ? raw.items.flatMap((item, index) =>
        item && typeof item === "object"
          ? [normalizeRow(item as RawRecord, id, course, index + 1)].filter(
              (row): row is TestPaperRow => Boolean(row),
            )
          : [],
      )
    : [];
  items.sort(
    (left, right) =>
      left.order - right.order || left._id.localeCompare(right._id),
  );
  return {
    _id: id,
    course,
    slug: stringValue(raw.slug) || testPaperSlugFromTitle(titleEn, titleZh),
    titleZh: titleZh || titleEn,
    titleEn: titleEn || titleZh,
    audioUrls: stringArray(raw.audioUrls),
    isPublished: booleanValue(raw.isPublished),
    items,
    createdAt: timestampValue(raw.createdAt, now),
    updatedAt: timestampValue(raw.updatedAt, now),
  };
}

function cleanPayload(value: unknown): RawRecord | unknown[] | unknown {
  if (Array.isArray(value)) return value.map(cleanPayload);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as RawRecord)
      .filter(([, item]) => item !== undefined)
      .map(([key, item]) => [key, cleanPayload(item)]),
  );
}

function cleanRecord(value: RawRecord): RawRecord {
  return cleanPayload(value) as RawRecord;
}

function normalizePayload(payload: RawRecord): RawRecord {
  const course = stringValue(payload.course);
  const titleZh = stringValue(payload.titleZh);
  const titleEn = stringValue(payload.titleEn);
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!course || (!titleZh && !titleEn) || items.length === 0) {
    throw new Error(
      "Test paper requires a course, title, and at least one question.",
    );
  }
  return {
    course,
    titleZh: titleZh || titleEn,
    titleEn: titleEn || titleZh,
    slug: testPaperSlugFromTitle(titleEn, titleZh),
    audioUrls: stringArray(payload.audioUrls),
    isPublished: booleanValue(payload.isPublished),
    items: items.map((item, index) => ({
      ...(item as RawRecord),
      _id: stringValue((item as RawRecord)._id) || `draft-${index + 1}`,
      course,
      testPaper: "",
    })),
  };
}

export async function fetchAdminTestPaperData(
  course?: string,
): Promise<IAdminTestPaper[]> {
  await ensureFirebaseAdminAccess();
  const snapshot = await getDocs(
    collection(firestoreDb, TEST_PAPER_COLLECTION),
  );
  return snapshot.docs
    .map((item) => mapPaper(item.id, item.data() as RawRecord))
    .filter((item): item is IAdminTestPaper =>
      Boolean(item && (!course || item.course === course)),
    )
    .sort((left, right) => left.titleEn.localeCompare(right.titleEn));
}

export async function createAdminTestPaperData(
  payload: RawRecord,
): Promise<IAdminTestPaper> {
  await ensureFirebaseAdminAccess();
  const normalized = normalizePayload(payload);
  const existing = await fetchAdminTestPaperData(normalized.course as string);
  const duplicate = existing.find(
    (paper) =>
      normalizedTitle(paper.titleEn) ===
        normalizedTitle(normalized.titleEn as string) ||
      normalizedTitle(paper.titleZh) ===
        normalizedTitle(normalized.titleZh as string) ||
      paper.slug === normalized.slug,
  );
  if (duplicate) {
    throw new Error(
      "A test paper with this title already exists in this course.",
    );
  }
  const paperRef = doc(collection(firestoreDb, TEST_PAPER_COLLECTION));
  const items = (normalized.items as RawRecord[]).map((item, index) => ({
    ...item,
    _id: `${paperRef.id}-${index + 1}`,
    testPaper: paperRef.id,
  }));
  await setDoc(paperRef, {
    ...cleanRecord({ ...normalized, items }),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return mapPaper(paperRef.id, { ...normalized, items }) as IAdminTestPaper;
}

export async function updateAdminTestPaperData(
  id: string,
  payload: RawRecord,
): Promise<IAdminTestPaper> {
  await ensureFirebaseAdminAccess();
  const normalizedId = stringValue(id);
  if (!normalizedId) throw new Error("Test paper id is required.");
  const normalized = normalizePayload(payload);
  const current = await fetchAdminTestPaperData();
  const existing = current.find((item) => item._id === normalizedId);
  const duplicate = current.find(
    (paper) =>
      paper._id !== normalizedId &&
      paper.course === normalized.course &&
      (normalizedTitle(paper.titleEn) ===
        normalizedTitle(normalized.titleEn as string) ||
        normalizedTitle(paper.titleZh) ===
          normalizedTitle(normalized.titleZh as string) ||
        paper.slug === normalized.slug),
  );
  if (duplicate) {
    throw new Error(
      "A test paper with this title already exists in this course.",
    );
  }
  const items = (normalized.items as RawRecord[]).map((item, index) => ({
    ...item,
    _id: stringValue(item._id) || `${normalizedId}-${index + 1}`,
    testPaper: normalizedId,
  }));
  await updateDoc(doc(firestoreDb, TEST_PAPER_COLLECTION, normalizedId), {
    ...cleanRecord({ ...normalized, items }),
    updatedAt: serverTimestamp(),
  });
  return mapPaper(normalizedId, {
    ...normalized,
    items,
    createdAt: existing?.createdAt,
    updatedAt: new Date().toISOString(),
  }) as IAdminTestPaper;
}

export async function updateAdminTestPaperPublication(
  id: string,
  isPublished: boolean,
): Promise<void> {
  await ensureFirebaseAdminAccess();
  await updateDoc(doc(firestoreDb, TEST_PAPER_COLLECTION, stringValue(id)), {
    isPublished,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteAdminTestPaperData(id: string): Promise<null> {
  await ensureFirebaseAdminAccess();
  await deleteDoc(doc(firestoreDb, TEST_PAPER_COLLECTION, stringValue(id)));
  return null;
}
