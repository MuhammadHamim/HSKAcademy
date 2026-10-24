import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  SUPPORT_MESSAGE_MAX_LENGTH,
  SUPPORT_MESSAGE_MIN_LENGTH,
  type ISupportThread,
} from "@repo/types";
import {
  getSupportThreadLastActivityAt,
  normalizeSupportThread,
} from "@repo/utils";
import { ensureFirebaseFullAdminAccess } from "@/lib/firebase/admin-access";
import { firestoreDb } from "@/lib/firebase/client";

const SUPPORT_THREADS_COLLECTION = "supportThreads";
const MAX_THREADS = 300;

type SendSupportMessageInput = {
  userId: string;
  userName: string;
  userEmail: string;
  body: string;
};

function normalizeString(value: string): string {
  return value.trim();
}

function validateMessageBody(value: string): string {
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

function buildAdminMessage(body: string) {
  return {
    id: crypto.randomUUID(),
    author: "admin" as const,
    authorName: "Support team",
    body,
    createdAt: new Date().toISOString(),
  };
}

export async function sendSupportMessageToLearner(
  input: SendSupportMessageInput,
): Promise<void> {
  await ensureFirebaseFullAdminAccess();

  const userId = normalizeString(input.userId);
  const userName = normalizeString(input.userName);
  const userEmail = normalizeString(input.userEmail).toLowerCase();
  const body = validateMessageBody(input.body);

  if (!userId || !userName || !userEmail) {
    throw new Error("A valid learner profile is required.");
  }

  const message = buildAdminMessage(body);
  const threadRef = doc(firestoreDb, SUPPORT_THREADS_COLLECTION, userId);

  await runTransaction(firestoreDb, async (transaction) => {
    const snapshot = await transaction.get(threadRef);

    if (!snapshot.exists()) {
      transaction.set(threadRef, {
        user: userId,
        userName,
        userEmail,
        messages: [message],
        replyEnabled: false,
        lastAdminMessageAt: message.createdAt,
        adminLastReadAt: message.createdAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const rawMessages = snapshot.data()?.messages;
    const existingMessages = Array.isArray(rawMessages) ? rawMessages : [];

    transaction.update(threadRef, {
      messages: [...existingMessages, message],
      lastAdminMessageAt: message.createdAt,
      adminLastReadAt: message.createdAt,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function replyToSupportThreadAsAdmin(
  threadId: string,
  bodyInput: string,
): Promise<void> {
  await ensureFirebaseFullAdminAccess();

  const normalizedThreadId = normalizeString(threadId);
  if (!normalizedThreadId) {
    throw new Error("A conversation is required.");
  }

  const message = buildAdminMessage(validateMessageBody(bodyInput));

  await updateDoc(
    doc(firestoreDb, SUPPORT_THREADS_COLLECTION, normalizedThreadId),
    {
      messages: arrayUnion(message),
      lastAdminMessageAt: message.createdAt,
      adminLastReadAt: message.createdAt,
      updatedAt: serverTimestamp(),
    },
  );
}

export async function setSupportReplyEnabled(
  threadId: string,
  enabled: boolean,
): Promise<void> {
  await ensureFirebaseFullAdminAccess();

  await updateDoc(doc(firestoreDb, SUPPORT_THREADS_COLLECTION, threadId), {
    replyEnabled: enabled,
    updatedAt: serverTimestamp(),
  });
}

export async function markSupportThreadReadByAdmin(
  threadId: string,
  readThroughAt: string,
): Promise<void> {
  await ensureFirebaseFullAdminAccess();

  await updateDoc(doc(firestoreDb, SUPPORT_THREADS_COLLECTION, threadId), {
    adminLastReadAt: readThroughAt,
    updatedAt: serverTimestamp(),
  });
}

function latestMessageTimestamps(messages: unknown[]): {
  admin: string;
  learner: string;
} {
  let admin = "";
  let learner = "";

  for (const entry of messages) {
    if (!entry || typeof entry !== "object") {
      continue;
    }

    const record = entry as Record<string, unknown>;
    const createdAt =
      typeof record.createdAt === "string" ? record.createdAt : "";

    if (!createdAt) {
      continue;
    }

    if (record.author === "admin" && (!admin || createdAt > admin)) {
      admin = createdAt;
    }

    if (record.author === "learner" && (!learner || createdAt > learner)) {
      learner = createdAt;
    }
  }

  return { admin, learner };
}

export async function deleteSupportMessage(
  threadId: string,
  messageId: string,
): Promise<void> {
  await ensureFirebaseFullAdminAccess();

  const normalizedThreadId = normalizeString(threadId);
  const normalizedMessageId = normalizeString(messageId);

  if (!normalizedThreadId || !normalizedMessageId) {
    throw new Error("A conversation and message are required.");
  }

  const threadRef = doc(
    firestoreDb,
    SUPPORT_THREADS_COLLECTION,
    normalizedThreadId,
  );

  await runTransaction(firestoreDb, async (transaction) => {
    const snapshot = await transaction.get(threadRef);

    if (!snapshot.exists()) {
      throw new Error("Conversation not found.");
    }

    const rawMessages = snapshot.data()?.messages;
    const messages = Array.isArray(rawMessages) ? rawMessages : [];
    const nextMessages = messages.filter((entry) => {
      if (!entry || typeof entry !== "object") {
        return true;
      }

      return (entry as Record<string, unknown>).id !== normalizedMessageId;
    });

    if (nextMessages.length === messages.length) {
      throw new Error("Message not found.");
    }

    const timestamps = latestMessageTimestamps(nextMessages);

    transaction.update(threadRef, {
      messages: nextMessages,
      lastAdminMessageAt: timestamps.admin,
      lastLearnerMessageAt: timestamps.learner,
      ...(nextMessages.length === 0 ? { replyEnabled: false } : {}),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function deleteSupportConversation(
  threadId: string,
): Promise<void> {
  await ensureFirebaseFullAdminAccess();

  const normalizedThreadId = normalizeString(threadId);
  if (!normalizedThreadId) {
    throw new Error("A conversation is required.");
  }

  await deleteDoc(
    doc(firestoreDb, SUPPORT_THREADS_COLLECTION, normalizedThreadId),
  );
}

function threadActivityMs(thread: ISupportThread): number {
  const parsed = Date.parse(getSupportThreadLastActivityAt(thread));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function subscribeToAdminSupportThreads(options: {
  onThreads: (threads: ISupportThread[]) => void;
  onError?: (error: Error) => void;
}): () => void {
  let unsubscribe: (() => void) | null = null;
  let disposed = false;

  void ensureFirebaseFullAdminAccess()
    .then(() => {
      if (disposed) {
        return;
      }

      unsubscribe = onSnapshot(
        query(
          collection(firestoreDb, SUPPORT_THREADS_COLLECTION),
          limit(MAX_THREADS),
        ),
        (snapshot) => {
          const threads = snapshot.docs
            .flatMap((item): ISupportThread[] => {
              const mapped = normalizeSupportThread(
                item.id,
                item.data() as Record<string, unknown>,
              );
              return mapped ? [mapped] : [];
            })
            .sort(
              (left, right) => threadActivityMs(right) - threadActivityMs(left),
            );

          options.onThreads(threads);
        },
        (error) => {
          options.onError?.(
            error instanceof Error
              ? error
              : new Error("Could not load learner messages."),
          );
        },
      );
    })
    .catch((error: unknown) => {
      if (disposed) {
        return;
      }

      options.onError?.(
        error instanceof Error
          ? error
          : new Error("Only an administrator can view learner messages."),
      );
    });

  return () => {
    disposed = true;
    unsubscribe?.();
  };
}
