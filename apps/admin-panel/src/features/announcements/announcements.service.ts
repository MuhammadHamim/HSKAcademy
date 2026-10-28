import { addDoc, collection, doc, getCountFromServer, getDocs, limit, orderBy, query, serverTimestamp, updateDoc } from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

export type AnnouncementKind = "notice" | "feature" | "guide";
export type Announcement = { id: string; title: string; body: string; kind: AnnouncementKind; published: boolean; showOnEntry?: boolean; pinned?: boolean; deleted?: boolean; createdAt?: { toDate: () => Date }; publishedAt?: { toDate: () => Date } };
export type AnnouncementReader = { id: string; name: string; email: string; readAt?: { toDate: () => Date } };
const announcements = collection(firestoreDb, "announcements");

export async function listAnnouncements(): Promise<Announcement[]> {
  const snapshot = await getDocs(query(announcements, orderBy("createdAt", "desc"), limit(50)));
  return snapshot.docs
    .map((entry) => ({ id: entry.id, ...(entry.data() as Omit<Announcement, "id">) }))
    .sort((left, right) => Number(Boolean(right.pinned)) - Number(Boolean(left.pinned))
      || (right.createdAt?.toDate().getTime() ?? 0) - (left.createdAt?.toDate().getTime() ?? 0));
}

export function isAnnouncementPermissionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; message?: unknown };
  return candidate.code === "permission-denied"
    || (typeof candidate.message === "string" && candidate.message.toLowerCase().includes("missing or insufficient permissions"));
}

export async function createAnnouncement(input: Pick<Announcement, "title" | "body" | "kind">, published: boolean, showOnEntry = false): Promise<void> {
  await addDoc(announcements, {
    ...input,
    published,
    showOnEntry,
    createdAt: serverTimestamp(),
    ...(published ? { publishedAt: serverTimestamp() } : {}),
  });
}

export async function setAnnouncementPublished(id: string, published: boolean): Promise<void> {
  await updateDoc(doc(firestoreDb, "announcements", id), {
    published,
    ...(published ? { publishedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export async function updateAnnouncement(id: string, input: Pick<Announcement, "title" | "body" | "kind">, showOnEntry?: boolean): Promise<void> {
  await updateDoc(doc(firestoreDb, "announcements", id), { ...input, ...(showOnEntry !== undefined ? { showOnEntry } : {}), updatedAt: serverTimestamp() });
}

export async function setAnnouncementShowOnEntry(id: string, showOnEntry: boolean): Promise<void> {
  await updateDoc(doc(firestoreDb, "announcements", id), { showOnEntry, updatedAt: serverTimestamp() });
}

export async function setAnnouncementPinned(id: string, pinned: boolean): Promise<void> {
  await updateDoc(doc(firestoreDb, "announcements", id), { pinned, updatedAt: serverTimestamp() });
}

/** Remove a post from learner feeds while retaining readership analytics. */
export async function deleteAnnouncement(id: string): Promise<void> {
  await updateDoc(doc(firestoreDb, "announcements", id), {
    published: false,
    deleted: true,
    deletedAt: serverTimestamp(),
  });
}

export async function listAnnouncementReaders(id: string): Promise<{ readers: AnnouncementReader[]; totalCount: number }> {
  const reads = collection(firestoreDb, "announcements", id, "reads");
  const [snapshot, count] = await Promise.all([
    getDocs(query(reads, orderBy("readAt", "desc"), limit(500))),
    getCountFromServer(reads),
  ]);
  return {
    readers: snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<AnnouncementReader, "id">) })),
    totalCount: count.data().count,
  };
}
