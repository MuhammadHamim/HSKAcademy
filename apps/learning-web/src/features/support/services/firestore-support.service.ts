import {
  arrayUnion,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  SUPPORT_MESSAGE_MAX_LENGTH,
  SUPPORT_MESSAGE_MIN_LENGTH,
  type ISupportThread,
  type IUser,
} from "@repo/types";
import { normalizeSupportThread } from "@repo/utils";
import { firestoreDb } from "@/lib/firebase/client";

const SUPPORT_THREADS_COLLECTION = "supportThreads";

function normalizeString(value: string): string {
  return value.trim();
}

export function subscribeToLearnerSupportThread(options: {
  learnerId: string;
  onThread: (thread: ISupportThread | null) => void;
  onError?: (error: Error) => void;
}): () => void {
  const learnerId = normalizeString(options.learnerId);
  if (!learnerId) {
    options.onThread(null);
    return () => undefined;
  }

  return onSnapshot(
    doc(firestoreDb, SUPPORT_THREADS_COLLECTION, learnerId),
    (snapshot) => {
      if (!snapshot.exists()) {
        options.onThread(null);
        return;
      }

      options.onThread(
        normalizeSupportThread(
          snapshot.id,
          snapshot.data() as Record<string, unknown>,
        ),
      );
    },
    (error) => {
      options.onError?.(
        error instanceof Error
          ? error
          : new Error("Could not load support messages."),
      );
    },
  );
}

function validateReplyBody(value: string): string {
  const body = value.trim();

  if (body.length < SUPPORT_MESSAGE_MIN_LENGTH) {
    throw new Error("Write a message before sending.");
  }

  if (body.length > SUPPORT_MESSAGE_MAX_LENGTH) {
    throw new Error(
      `Messages must be at most ${SUPPORT_MESSAGE_MAX_LENGTH} characters.`,
    );
  }

  return body;
}

export async function replyToSupportThread(
  threadId: string,
  bodyInput: string,
  learner: IUser,
): Promise<void> {
  const body = validateReplyBody(bodyInput);
  const createdAt = new Date().toISOString();

  await updateDoc(doc(firestoreDb, SUPPORT_THREADS_COLLECTION, threadId), {
    messages: arrayUnion({
      id: crypto.randomUUID(),
      author: "learner",
      authorName: normalizeString(learner.name) || "Learner",
      body,
      createdAt,
    }),
    lastLearnerMessageAt: createdAt,
    updatedAt: serverTimestamp(),
  });
}

export async function markLearnerSupportMessagesRead(
  threadId: string,
  readThroughAt: string,
): Promise<void> {
  await updateDoc(doc(firestoreDb, SUPPORT_THREADS_COLLECTION, threadId), {
    learnerLastReadAt: readThroughAt,
    updatedAt: serverTimestamp(),
  });
}
