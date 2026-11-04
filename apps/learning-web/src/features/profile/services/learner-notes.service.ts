import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

export type LearnerNote = {
  id: string;
  title: string;
  body: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};

function notesCollection(userId: string) {
  return collection(firestoreDb, "users", userId, "notes");
}

export function watchLearnerNotes(
  userId: string,
  onItems: (items: LearnerNote[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    query(notesCollection(userId), orderBy("updatedAt", "desc"), limit(100)),
    (snapshot) => {
      onItems(
        snapshot.docs.map((entry) => ({
          id: entry.id,
          ...(entry.data() as Omit<LearnerNote, "id">),
        })),
      );
    },
    onError,
  );
}

export async function createLearnerNote(
  userId: string,
  input: Pick<LearnerNote, "title" | "body">,
): Promise<void> {
  await addDoc(notesCollection(userId), {
    title: input.title.trim(),
    body: input.body,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateLearnerNote(
  userId: string,
  noteId: string,
  input: Pick<LearnerNote, "title" | "body">,
): Promise<void> {
  await updateDoc(doc(firestoreDb, "users", userId, "notes", noteId), {
    title: input.title.trim(),
    body: input.body,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteLearnerNote(
  userId: string,
  noteId: string,
): Promise<void> {
  await deleteDoc(doc(firestoreDb, "users", userId, "notes", noteId));
}
