import type { ICourse, ILesson } from "@repo/types";
import { fetchLessonBootstrapFromFirestore } from "@/features/lesson/services/firestore-lesson-bootstrap.service";
import { fetchPublishedTestPapersByCourseId } from "@/features/test-papers/services/firestore-test-paper.service";

const DOWNLOADS_KEY = "hsk-learning-offline-courses-v1";
const OFFLINE_MEDIA_CACHE = "hsk-learning-media-v1";

export type OfflineCourseDownload = {
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  lessonCount: number;
  downloadedAt: string;
};

export function getOfflineCourseDownloads(userId: string): OfflineCourseDownload[] {
  if (!userId) return [];
  try {
    const value = JSON.parse(
      localStorage.getItem(`${DOWNLOADS_KEY}.${encodeURIComponent(userId)}`) ?? "[]",
    );
    return Array.isArray(value) ? (value as OfflineCourseDownload[]) : [];
  } catch {
    return [];
  }
}

export async function downloadCourseForOffline(
  userId: string,
  course: ICourse,
  lessons: ILesson[],
  onProgress: (completed: number, total: number) => void,
): Promise<void> {
  if (!userId) throw new Error("Sign in to download offline content.");
  // Fetching each full lesson asks Firestore to persist every content document
  // into its existing IndexedDB cache, which the lesson routes use offline.
  let completed = 0;
  const testPapersPromise = fetchPublishedTestPapersByCourseId(course._id);
  for (const lesson of lessons) {
    const payload = await fetchLessonBootstrapFromFirestore(course.slug, lesson.order, {
      include: "all",
    });
    const audioUrls = new Set<string>([
      ...(lesson.listeningAudioUrls ?? []),
      ...(lesson.listeningAudioUrl ? [lesson.listeningAudioUrl] : []),
    ]);
    for (const exercise of payload.exercises) {
      collectAudioUrls(exercise, audioUrls);
    }
    await cacheAudioFiles(audioUrls);
    completed += 1;
    onProgress(completed, lessons.length);
  }
  const testPapers = await testPapersPromise;
  const testPaperAudioUrls = new Set<string>(
    testPapers.flatMap((paper) => paper.audioUrls),
  );
  for (const paper of testPapers) {
    for (const item of paper.items) collectAudioUrls(item, testPaperAudioUrls);
  }
  await cacheAudioFiles(testPaperAudioUrls);

  const downloads = getOfflineCourseDownloads(userId).filter(
    (entry) => entry.courseId !== course._id,
  );
  downloads.push({
    courseId: course._id,
    courseSlug: course.slug,
    courseTitle: course.titleEn,
    lessonCount: lessons.length,
    downloadedAt: new Date().toISOString(),
  });
  localStorage.setItem(
    `${DOWNLOADS_KEY}.${encodeURIComponent(userId)}`,
    JSON.stringify(downloads),
  );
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

async function cacheAudioFiles(urls: Set<string>): Promise<void> {
  if (typeof caches === "undefined" || urls.size === 0) return;
  const cache = await caches.open(OFFLINE_MEDIA_CACHE);
  for (const url of urls) {
    if (await cache.match(url)) continue;
    try {
      const response = await fetch(url, { mode: "cors" });
      if (response.ok) {
        await cache.put(url, response.clone());
        continue;
      }
    } catch {
      // Some media hosts do not expose CORS; an opaque response can still play
      // through an audio element and can be stored for offline requests.
    }
    try {
      const opaqueResponse = await fetch(url, { mode: "no-cors" });
      if (opaqueResponse.type === "opaque") await cache.put(url, opaqueResponse);
    } catch {
      // Continue downloading the remaining lesson content.
    }
  }
}

export function clearOfflineCourseDownloads(userId: string): void {
  if (userId) {
    localStorage.removeItem(`${DOWNLOADS_KEY}.${encodeURIComponent(userId)}`);
  }
}
