import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, setDoc, Timestamp, type Unsubscribe } from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

export type AnnouncementKind = "notice" | "feature" | "guide";
export type LearnerAnnouncement = { id: string; title: string; body: string; kind: AnnouncementKind; publishedAt?: Timestamp; isRead: boolean };

export function watchLearnerAnnouncements(userId: string, onItems: (items: LearnerAnnouncement[]) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(query(collection(firestoreDb, "announcements"), orderBy("publishedAt", "desc"), limit(50)), (snapshot) => {
    const published = snapshot.docs.filter((entry) => entry.data().published === true);
    void Promise.all(published.map(async (entry) => {
      const read = await getDoc(doc(firestoreDb, "announcements", entry.id, "reads", userId));
      return { id: entry.id, ...(entry.data() as Omit<LearnerAnnouncement, "id" | "isRead">), isRead: read.exists() };
    })).then(onItems).catch((error: unknown) => onError(error instanceof Error ? error : new Error("Could not load update status.")));
  }, onError);
}

export async function markAnnouncementRead(item: LearnerAnnouncement, userId: string, name: string, email: string): Promise<void> {
  await setDoc(doc(firestoreDb, "announcements", item.id, "reads", userId), {
    userId,
    name: name.trim(),
    email: email.trim(),
    readAt: Timestamp.now(),
  }, { merge: true });
}
