import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";
import type { IStory, IStoryChapter, IStoryProgress } from "./types";

const storiesRef = collection(firestoreDb, "stories");

function withId<T>(snapshot: { id: string; data(): Record<string, unknown> }) {
  return { ...snapshot.data(), _id: snapshot.id } as unknown as T;
}

export async function listStories(
  params: { hskLevel?: number; genre?: string; search?: string } = {},
) {
  const filters = [where("publishStatus", "==", "published")];
  if (params.hskLevel) filters.push(where("hskLevel", "==", params.hskLevel));
  if (params.genre) filters.push(where("genre", "==", params.genre));
  const result = await getDocs(
    query(storiesRef, ...filters, orderBy("updatedAt", "desc"), limit(100)),
  );
  const search = params.search?.trim().toLocaleLowerCase();
  return result.docs
    .map((snapshot) => withId<IStory>(snapshot))
    .filter(
      (story) =>
        !search ||
        [story.titleEn, story.titleZh, story.description, ...story.tags]
          .join(" ")
          .toLocaleLowerCase()
          .includes(search),
    )
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
}

export async function getStory(slug: string) {
  const result = await getDocs(
    query(
      storiesRef,
      where("slug", "==", slug),
      where("publishStatus", "==", "published"),
      limit(1),
    ),
  );
  const snapshot = result.docs[0];
  if (!snapshot) {
    throw new Error("Story not found or not published.");
  }
  return withId<IStory>(snapshot);
}

export async function listChapters(storyId: string) {
  const result = await getDocs(
    query(
      collection(firestoreDb, "stories", storyId, "chapters"),
      where("publishStatus", "==", "published"),
      orderBy("chapterNumber", "asc"),
    ),
  );
  return result.docs.map((snapshot) => withId<IStoryChapter>(snapshot));
}

export async function getChapter(storyId: string, chapterSlug: string) {
  const chapterRef = collection(firestoreDb, "stories", storyId, "chapters");
  const result = await getDocs(
    query(
      chapterRef,
      where("slug", "==", chapterSlug),
      where("publishStatus", "==", "published"),
      limit(1),
    ),
  );
  const snapshot = result.docs[0];
  if (!snapshot) {
    throw new Error("Chapter not found or not published.");
  }
  return withId<IStoryChapter>(snapshot);
}

export async function saveStoryProgress(
  storyId: string,
  _token: string,
  payload: {
    chapterNumber: number;
    scrollProgress: number;
    additionalTimeMs?: number;
    markCompleted?: boolean;
  },
): Promise<IStoryProgress> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error("Sign in to save story progress.");
  const ref = doc(firestoreDb, "users", user.uid, "storyProgress", storyId);
  const previous = await getDoc(ref);
  const old = previous.data();
  const completed = new Set<number>(
    Array.isArray(old?.completedChapterNumbers)
      ? (old.completedChapterNumbers as number[])
      : [],
  );
  if (payload.markCompleted) completed.add(payload.chapterNumber);
  const progress = {
    userId: user.uid,
    story: storyId,
    lastChapterNumber: payload.chapterNumber,
    completedChapterNumbers: [...completed],
    scrollProgressByChapter: {
      ...(old?.scrollProgressByChapter as Record<string, number> | undefined),
      [String(payload.chapterNumber)]: payload.scrollProgress,
    },
    lastReadAt: new Date().toISOString(),
    totalReadingTimeMs:
      Number(old?.totalReadingTimeMs ?? 0) + (payload.additionalTimeMs ?? 0),
  } satisfies IStoryProgress;
  await setDoc(ref, progress);
  return progress;
}
