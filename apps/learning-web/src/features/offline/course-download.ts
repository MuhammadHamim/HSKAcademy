import type { ICourse, ILesson } from "@repo/types";
import {
  collection,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Query,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";
import {
  fetchPublishedCourseBySlug,
  fetchPublishedLessonsByCourseId,
} from "@/features/course/services/firestore-course.service";
import {
  fetchLessonExercisesByLessonId,
  fetchLessonGrammarByLessonId,
  fetchLessonReadingsByLessonId,
  fetchLessonVocabularyByLessonId,
} from "@/features/lesson/services/firestore-lesson-content.service";
import { fetchPublishedTestPapersByCourseId } from "@/features/test-papers/services/firestore-test-paper.service";

const DOWNLOADS_KEY = "hsk-learning-offline-courses-v1";
const OFFLINE_MEDIA_CACHE = "hsk-learning-media-v1";
export const OFFLINE_CONTENT_UPDATED_EVENT = "hsk-offline-course-updated";
export const OFFLINE_COURSE_DOWNLOADS_CHANGED_EVENT =
  "hsk-offline-downloads-changed";

export type OfflineCourseDownload = {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  lessonCount: number;
  downloadedAt: string;
  complete: boolean;
  completedParts: string[];
};

export type OfflineCourseUpdate = {
  courseTitle: string;
  changedCount: number;
  mediaReady: boolean;
};

function getDownloadsKey(userId: string): string {
  return `${DOWNLOADS_KEY}.${encodeURIComponent(userId)}`;
}

export function getOfflineCourseDownloads(
  userId: string,
): OfflineCourseDownload[] {
  if (!userId) return [];
  try {
    const value = JSON.parse(localStorage.getItem(getDownloadsKey(userId)) ?? "[]");
    return Array.isArray(value) ? (value as OfflineCourseDownload[]) : [];
  } catch {
    return [];
  }
}

function saveDownloadCheckpoint(
  userId: string,
  entry: OfflineCourseDownload,
): void {
  const currentDownloads = getOfflineCourseDownloads(userId);
  const previousEntry = currentDownloads.find(
    (item) => item.courseId === entry.courseId,
  );
  const downloads = currentDownloads.filter(
    (item) => item.courseId !== entry.courseId,
  );
  downloads.push(entry);
  localStorage.setItem(getDownloadsKey(userId), JSON.stringify(downloads));
  if (
    typeof window !== "undefined" &&
    (!previousEntry || previousEntry.complete !== entry.complete)
  ) {
    window.dispatchEvent(new Event(OFFLINE_COURSE_DOWNLOADS_CHANGED_EVENT));
  }
}

export async function downloadCourseForOffline(
  userId: string,
  course: ICourse,
  _lessons: ILesson[],
  onProgress: (completed: number, total: number) => void,
): Promise<void> {
  if (!userId) throw new Error("Sign in to download offline content.");
  if (typeof navigator !== "undefined" && navigator.storage?.persist) {
    await navigator.storage.persist().catch(() => false);
  }

  // Always check the current server catalog when starting or resuming. The
  // content queries below request server snapshots so an old cache cannot
  // falsely mark a part as complete.
  const currentCourse = await fetchPublishedCourseBySlug(course.slug, {
    source: "server",
  });
  const lessons = await fetchPublishedLessonsByCourseId(currentCourse._id, {
    source: "server",
  });
  const totalParts = lessons.length * 4 + 1;
  const oldEntry = getOfflineCourseDownloads(userId).find(
    (item) => item.courseId === currentCourse._id,
  );
  const validLessonIds = new Set(lessons.map((lesson) => lesson._id));
  const completedParts = new Set(
    (oldEntry?.completedParts ?? []).filter((part) => {
      if (part === "test-papers") return true;
      const lessonId = part.split(":")[1];
      return lessonId ? validLessonIds.has(lessonId) : false;
    }),
  );
  let entry: OfflineCourseDownload = {
    courseId: currentCourse._id,
    courseSlug: currentCourse.slug,
    courseTitle: currentCourse.titleEn,
    lessonCount: lessons.length,
    downloadedAt: oldEntry?.downloadedAt ?? new Date().toISOString(),
    complete: false,
    completedParts: [...completedParts],
  };
  saveDownloadCheckpoint(userId, entry);
  onProgress(completedParts.size, totalParts);

  const commitPart = (part: string) => {
    completedParts.add(part);
    entry = { ...entry, completedParts: [...completedParts] };
    saveDownloadCheckpoint(userId, entry);
    onProgress(completedParts.size, totalParts);
  };

  for (const lesson of lessons) {
    const contentParts = [
      {
        key: `lesson:${lesson._id}:vocabulary`,
        fetch: () =>
          fetchLessonVocabularyByLessonId(lesson._id, { source: "server" }),
      },
      {
        key: `lesson:${lesson._id}:exercises`,
        fetch: () =>
          fetchLessonExercisesByLessonId(lesson._id, { source: "server" }),
      },
      {
        key: `lesson:${lesson._id}:readings`,
        fetch: () =>
          fetchLessonReadingsByLessonId(lesson._id, { source: "server" }),
      },
      {
        key: `lesson:${lesson._id}:grammar`,
        fetch: () =>
          fetchLessonGrammarByLessonId(lesson._id, { source: "server" }),
      },
    ];

    const baseAudioUrls = new Set<string>([
      ...(lesson.listeningAudioUrls ?? []),
      ...(lesson.listeningAudioUrl ? [lesson.listeningAudioUrl] : []),
    ]);
    await cacheAudioFiles(baseAudioUrls);

    for (const part of contentParts) {
      if (completedParts.has(part.key)) {
        onProgress(completedParts.size, totalParts);
        continue;
      }
      const items = await part.fetch();
      const audioUrls = new Set<string>();
      for (const item of items) collectAudioUrls(item, audioUrls);
      await cacheAudioFiles(audioUrls);
      commitPart(part.key);
    }
  }

  if (!completedParts.has("test-papers")) {
    const testPapers = await fetchPublishedTestPapersByCourseId(
      currentCourse._id,
      { source: "server" },
    );
    const testPaperAudioUrls = new Set<string>(
      testPapers.flatMap((paper) => paper.audioUrls),
    );
    for (const paper of testPapers) {
      for (const item of paper.items) collectAudioUrls(item, testPaperAudioUrls);
    }
    await cacheAudioFiles(testPaperAudioUrls);
    commitPart("test-papers");
  }

  entry = { ...entry, complete: true, downloadedAt: new Date().toISOString() };
  saveDownloadCheckpoint(userId, entry);
}

function collectAudioUrls(value: unknown, urls: Set<string>, depth = 0): void {
  if (depth > 6 || !value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collectAudioUrls(item, urls, depth + 1);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (
      typeof child === "string" &&
      /audio|sound|recording|url/i.test(key) &&
      /^https?:\/\//i.test(child)
    ) {
      urls.add(child);
    } else if (child && typeof child === "object") {
      collectAudioUrls(child, urls, depth + 1);
    }
  }
}

async function cacheAudioFiles(
  urls: Set<string>,
  forceRefresh = false,
): Promise<void> {
  if (typeof caches === "undefined" || urls.size === 0) return;
  const cache = await caches.open(OFFLINE_MEDIA_CACHE);
  for (const url of urls) {
    if (!forceRefresh && (await cache.match(url))) continue;
    try {
      const response = await fetch(url, { mode: "cors" });
      if (response.ok) {
        await cache.put(url, response.clone());
        continue;
      }
    } catch {
      // Try storing an opaque response for hosts that do not allow CORS reads.
    }
    try {
      const response = await fetch(url, { mode: "no-cors" });
      if (response.type === "opaque") {
        await cache.put(url, response);
        continue;
      }
    } catch {
      // Report failure below so this URL can be retried on the next resume.
    }
    throw new Error("A course audio file could not be saved for offline use.");
  }
}

function documentSignature(data: DocumentData): string {
  const updatedAt = data.updatedAt as
    | { toMillis?: () => number }
    | string
    | number
    | undefined;
  if (updatedAt && typeof updatedAt === "object" && updatedAt.toMillis) {
    const preciseTimestamp = updatedAt as {
      seconds?: number;
      nanoseconds?: number;
    };
    if (
      typeof preciseTimestamp.seconds === "number" &&
      typeof preciseTimestamp.nanoseconds === "number"
    ) {
      return `${preciseTimestamp.seconds}:${preciseTimestamp.nanoseconds}`;
    }
    return String(updatedAt.toMillis());
  }
  if (updatedAt !== undefined) return String(updatedAt);
  return JSON.stringify(data);
}

export function watchOfflineCourseUpdates(
  userId: string,
): () => void {
  const downloadedCourses = getOfflineCourseDownloads(userId).filter(
    (entry) => entry.complete,
  );
  const allUnsubscribers: Array<() => void> = [];

  for (const course of downloadedCourses) {
    const targets: Array<{ query: Query<DocumentData>; label: string }> = [
      {
        query: query(
          collection(firestoreDb, "courses"),
          where("slug", "==", course.courseSlug),
          where("isPublished", "==", true),
        ),
        label: "course",
      },
      ...["lessons", "vocabularies", "readings", "grammar", "exercises"].map(
        (collectionName) => ({
          query: query(
            collection(firestoreDb, collectionName),
            where("course", "==", course.courseId),
          ),
          label: collectionName,
        }),
      ),
      {
        query: query(
          collection(firestoreDb, "testPapers"),
          where("course", "==", course.courseId),
          where("isPublished", "==", true),
        ),
        label: "test papers",
      },
    ];

    let changedCount = 0;
    let notifyTimer: number | undefined;
    let mediaTasks: Array<Promise<boolean>> = [];
    for (const target of targets) {
      const versions = new Map<string, string>();
      let hasBaseline = false;
      const unsubscribe = onSnapshot(
        target.query,
        { includeMetadataChanges: true },
        (snapshot) => {
          const nextVersions = new Map<string, string>();
          const modifiedDocs: DocumentData[] = [];
          for (const item of snapshot.docs) {
            const data = item.data();
            const signature = documentSignature(data);
            nextVersions.set(item.id, signature);
            if (hasBaseline && versions.get(item.id) !== signature) {
              modifiedDocs.push(data);
            }
          }
          if (hasBaseline) {
            const removedCount = [...versions.keys()].filter(
              (id) => !nextVersions.has(id),
            ).length;
            const changes = modifiedDocs.length + removedCount;
            changedCount += changes;
            if (changes > 0) {
              const urls = new Set<string>();
              for (const data of modifiedDocs) collectAudioUrls(data, urls);
              mediaTasks.push(
                cacheAudioFiles(urls, true)
                  .then(() => true)
                  .catch(() => false),
              );
              if (notifyTimer !== undefined) window.clearTimeout(notifyTimer);
              notifyTimer = window.setTimeout(() => {
                const pendingMedia = mediaTasks;
                const changedItems = changedCount;
                mediaTasks = [];
                changedCount = 0;
                notifyTimer = undefined;
                void Promise.all(pendingMedia).then((mediaResults) => {
                  window.dispatchEvent(
                    new CustomEvent<OfflineCourseUpdate>(
                      OFFLINE_CONTENT_UPDATED_EVENT,
                      {
                        detail: {
                          courseTitle: course.courseTitle,
                          changedCount: changedItems,
                          mediaReady: mediaResults.every(Boolean),
                        },
                      },
                    ),
                  );
                });
              }, 800);
            }
          }
          versions.clear();
          for (const [id, signature] of nextVersions) versions.set(id, signature);
          hasBaseline = true;
        },
        () => undefined,
      );
      allUnsubscribers.push(() => {
        unsubscribe();
        if (notifyTimer !== undefined) window.clearTimeout(notifyTimer);
      });
    }
  }

  return () => allUnsubscribers.forEach((unsubscribe) => unsubscribe());
}

export function clearOfflineCourseDownloads(userId: string): void {
  if (userId) {
    localStorage.removeItem(getDownloadsKey(userId));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(OFFLINE_COURSE_DOWNLOADS_CHANGED_EVENT));
    }
  }
}
