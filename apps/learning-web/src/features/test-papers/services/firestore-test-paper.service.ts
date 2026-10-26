import type { IExercise } from "@repo/types";
import {
  Timestamp,
  collection,
  getDocs,
  getDocsFromServer,
  query,
  where,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

const COLLECTION = "testPapers";

type RawRecord = Record<string, unknown>;
export type LearnerTestPaper = {
  _id: string;
  course: string;
  slug: string;
  titleZh: string;
  titleEn: string;
  audioUrls: string[];
  items: IExercise[];
  createdAt: string;
  updatedAt: string;
};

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
function arrayValue(value: unknown): string[] {
  return Array.isArray(value)
    ? Array.from(
        new Set(
          value
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean),
        ),
      ).slice(0, 5)
    : [];
}
function timestampValue(value: unknown, fallback: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value)))
    return new Date(value).toISOString();
  return fallback;
}
function mapPaper(snapshot: {
  id: string;
  data: () => RawRecord;
}): LearnerTestPaper | null {
  const data = snapshot.data();
  const course = stringValue(data.course);
  const titleEn = stringValue(data.titleEn);
  const titleZh = stringValue(data.titleZh);
  if (!course || (!titleEn && !titleZh)) return null;
  const now = new Date().toISOString();
  const items = Array.isArray(data.items)
    ? data.items.flatMap((raw, index) => {
        if (!raw || typeof raw !== "object") return [];
        const item = raw as RawRecord;
        const title =
          item.title && typeof item.title === "object"
            ? (item.title as RawRecord)
            : {};
        const type = stringValue(item.type);
        const section = stringValue(item.section);
        const normalizedTitle = {
          zh: stringValue(title.zh) || stringValue(item.titleZh),
          en: stringValue(title.en) || stringValue(item.titleEn),
        };
        if (!type || !section || (!normalizedTitle.zh && !normalizedTitle.en))
          return [];
        return [
          {
            ...item,
            _id: stringValue(item._id) || `${snapshot.id}-${index + 1}`,
            course,
            testPaper: snapshot.id,
            type,
            section,
            title: {
              zh: normalizedTitle.zh || normalizedTitle.en,
              en: normalizedTitle.en || normalizedTitle.zh,
            },
            order: Number(item.order) || index + 1,
            createdAt: timestampValue(item.createdAt, now),
            updatedAt: timestampValue(item.updatedAt, now),
          } as unknown as IExercise,
        ];
      })
    : [];
  items.sort(
    (left, right) =>
      left.order - right.order || left._id.localeCompare(right._id),
  );
  return {
    _id: snapshot.id,
    course,
    slug: stringValue(data.slug) || testPaperSlugFromTitle(titleEn, titleZh),
    titleZh: titleZh || titleEn,
    titleEn: titleEn || titleZh,
    audioUrls: arrayValue(data.audioUrls),
    items,
    createdAt: timestampValue(data.createdAt, now),
    updatedAt: timestampValue(data.updatedAt, now),
  };
}

export async function fetchPublishedTestPapersByCourseId(
  courseId: string,
  options?: { source?: "cache-first" | "server" },
): Promise<LearnerTestPaper[]> {
  const normalizedCourseId = courseId.trim();
  if (!normalizedCourseId) return [];
  const targetQuery = query(
      collection(firestoreDb, COLLECTION),
      where("course", "==", normalizedCourseId),
      where("isPublished", "==", true),
    );
  const snapshot =
    options?.source === "server"
      ? await getDocsFromServer(targetQuery)
      : await getDocs(targetQuery);
  return snapshot.docs
    .map((item) =>
      mapPaper({ id: item.id, data: () => item.data() as RawRecord }),
    )
    .filter((item): item is LearnerTestPaper => Boolean(item))
    .sort((left, right) => left.titleEn.localeCompare(right.titleEn));
}

export async function fetchPublishedTestPaperById(
  id: string,
): Promise<LearnerTestPaper> {
  const snapshot = await getDocs(
    query(
      collection(firestoreDb, COLLECTION),
      where("isPublished", "==", true),
    ),
  );
  const found = snapshot.docs.find((item) => item.id === id);
  const paper = found
    ? mapPaper({ id: found.id, data: () => found.data() as RawRecord })
    : null;
  if (!paper) throw new Error("Test paper not found.");
  return paper;
}

export async function fetchPublishedTestPaperByRouteKey(
  courseId: string,
  routeKey: string,
): Promise<LearnerTestPaper> {
  const papers = await fetchPublishedTestPapersByCourseId(courseId);
  const normalizedKey = decodeURIComponent(routeKey).trim();
  const paper = papers.find(
    (candidate) =>
      candidate._id === normalizedKey || candidate.slug === normalizedKey,
  );
  if (!paper) throw new Error("Test paper not found.");
  return paper;
}
