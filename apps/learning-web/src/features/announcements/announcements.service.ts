import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, setDoc, Timestamp, where, type Unsubscribe } from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

export type AnnouncementKind = "notice" | "feature" | "guide";
export type LearnerAnnouncement = { id: string; title: string; body: string; kind: AnnouncementKind; publishedAt?: Timestamp; readAt?: Timestamp; isRead: boolean };

export function getLearnerAnnouncementLoadMessage(error: unknown): string {
  const firestoreError = error as { code?: unknown; message?: unknown } | null;
  const code = typeof firestoreError?.code === "string" ? firestoreError.code : "";
  const detail = typeof firestoreError?.message === "string" ? firestoreError.message.toLowerCase() : "";

  if (code === "permission-denied" || detail.includes("missing or insufficient permissions")) {
    return "Firestore denied access to updates. Sign in again, and confirm the published announcements rules are deployed to the same Firebase project as this site.";
  }
  if (code === "failed-precondition" || detail.includes("requires an index")) {
    return "The announcements index is still building or unavailable. Wait a few minutes, then retry.";
  }
  if (code === "unavailable" || code === "deadline-exceeded") {
    return "Updates are temporarily unreachable. Check your connection and retry.";
  }
  return "We couldn’t load updates right now. Please try again in a moment.";
}

export function watchLearnerAnnouncements(userId: string, onItems: (items: LearnerAnnouncement[]) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(query(
    collection(firestoreDb, "announcements"),
    where("published", "==", true),
    orderBy("publishedAt", "desc"),
    limit(50),
  ), (snapshot) => {
    void Promise.all(snapshot.docs.map(async (entry) => {
      const read = await getDoc(doc(firestoreDb, "announcements", entry.id, "reads", userId));
      const readAt = read.exists() ? read.data().readAt as Timestamp | undefined : undefined;
      return { id: entry.id, ...(entry.data() as Omit<LearnerAnnouncement, "id" | "isRead" | "readAt">), isRead: read.exists(), readAt };
    })).then(onItems).catch((error: unknown) => onError(error instanceof Error ? error : new Error("Could not load update status.")));
  }, onError);
}

export async function markAnnouncementRead(item: LearnerAnnouncement, userId: string, name: string, email: string): Promise<Timestamp> {
  const readAt = Timestamp.now();
  await setDoc(doc(firestoreDb, "announcements", item.id, "reads", userId), {
    userId,
    name: name.trim(),
    email: email.trim(),
    readAt,
  }, { merge: true });
  return readAt;
}
