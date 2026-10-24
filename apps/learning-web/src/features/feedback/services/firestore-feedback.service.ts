import { useCallback } from "react";
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { FEEDBACK_CATEGORIES } from "@repo/types";
import type {
  FeedbackCategory,
  FeedbackStatus,
  ICreateFeedbackMessagePayload,
  ICreateLearnerFeedbackPayload,
  IFeedbackMessage,
  ILearnerFeedback,
  IUser,
} from "@repo/types";
import { firestoreDb } from "@/lib/firebase/client";
import { useLearnerFeedbackStore } from "../stores/learner-feedback.store";

const FEEDBACK_COLLECTION = "feedback";
const MIN_MESSAGE_LENGTH = 8;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_SOURCE_PATH_LENGTH = 180;
const MAX_REPLY_LENGTH = 2000;

export type LearnerFeedbackQuery = {
  data: ILearnerFeedback[];
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
};

export function isLearnerFeedbackUnread(item: ILearnerFeedback): boolean {
  if (!item.lastAdminActivityAt) {
    return false;
  }

  if (!item.learnerLastReadAt) {
    return true;
  }

  return (
    Date.parse(item.lastAdminActivityAt) > Date.parse(item.learnerLastReadAt)
  );
}

function isValidFeedbackCategory(value: string): value is FeedbackCategory {
  return (FEEDBACK_CATEGORIES as readonly string[]).includes(value);
}

function normalizeString(value: string | undefined | null): string {
  return (value ?? "").trim();
}

function normalizeEmail(value: string | undefined | null): string {
  return normalizeString(value).toLowerCase();
}

function normalizeStatus(value: unknown): FeedbackStatus {
  return value === "reviewed" || value === "resolved" ? value : "new";
}

function normalizeDate(value: unknown, fallback: string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof value.toDate === "function"
  ) {
    const date = value.toDate();
    if (date instanceof Date && !Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }

  return fallback;
}

function normalizeMessages(value: unknown): IFeedbackMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") {
      return [];
    }

    const message = entry as Record<string, unknown>;
    const body = normalizeString(
      typeof message.body === "string" ? message.body : undefined,
    );
    const author = message.author === "admin" ? "admin" : "learner";
    if (!body) {
      return [];
    }

    return [
      {
        id: normalizeString(
          typeof message.id === "string" ? message.id : undefined,
        ),
        author,
        authorName:
          normalizeString(
            typeof message.authorName === "string"
              ? message.authorName
              : undefined,
          ) || (author === "admin" ? "Admin" : "Learner"),
        body,
        createdAt:
          typeof message.createdAt === "string"
            ? message.createdAt
            : new Date().toISOString(),
      },
    ];
  });
}

function mapFeedbackSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ILearnerFeedback | null {
  const data = snapshot.data();
  const user = normalizeString(data.user);
  const userName = normalizeString(data.userName);
  const userEmail = normalizeEmail(data.userEmail);
  const category = normalizeString(data.category) as FeedbackCategory;
  const message = normalizeString(data.message);

  if (
    !user ||
    !userName ||
    !userEmail ||
    !message ||
    !isValidFeedbackCategory(category)
  ) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const adminNote = normalizeString(data.adminNote);
  const deletedAt = normalizeString(data.deletedAt);

  return {
    _id: snapshot.id,
    user,
    userName,
    userEmail,
    category,
    message,
    ...(normalizeString(data.sourcePath)
      ? { sourcePath: normalizeString(data.sourcePath) }
      : {}),
    status: normalizeStatus(data.status),
    ...(adminNote ? { adminNote } : {}),
    messages: normalizeMessages(data.messages),
    ...(deletedAt ? { deletedAt } : {}),
    ...(data.deletedBy === "admin" || data.deletedBy === "learner"
      ? { deletedBy: data.deletedBy }
      : {}),
    ...(normalizeDate(data.lastLearnerActivityAt, "")
      ? {
          lastLearnerActivityAt: normalizeDate(
            data.lastLearnerActivityAt,
            nowIso,
          ),
        }
      : {}),
    ...(normalizeDate(data.lastAdminActivityAt, "")
      ? { lastAdminActivityAt: normalizeDate(data.lastAdminActivityAt, nowIso) }
      : {}),
    ...(normalizeDate(data.learnerLastReadAt, "")
      ? { learnerLastReadAt: normalizeDate(data.learnerLastReadAt, nowIso) }
      : {}),
    ...(normalizeDate(data.adminLastReadAt, "")
      ? { adminLastReadAt: normalizeDate(data.adminLastReadAt, nowIso) }
      : {}),
    createdAt: normalizeDate(data.createdAt, nowIso),
    updatedAt: normalizeDate(data.updatedAt, nowIso),
  };
}

export async function fetchLearnerFeedbackFromFirestore(
  learnerId: string,
): Promise<ILearnerFeedback[]> {
  const normalizedLearnerId = normalizeString(learnerId);
  if (!normalizedLearnerId) {
    return [];
  }

  const snapshot = await getDocs(
    query(
      collection(firestoreDb, FEEDBACK_COLLECTION),
      where("user", "==", normalizedLearnerId),
    ),
  );

  return snapshot.docs
    .map((item) => mapFeedbackSnapshot(item))
    .filter((item): item is ILearnerFeedback => Boolean(item))
    .filter((item) => !item.deletedAt)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function subscribeToLearnerFeedback(options: {
  learnerId: string;
  onItems: (items: ILearnerFeedback[]) => void;
  onError?: (error: Error) => void;
}): () => void {
  const normalizedLearnerId = normalizeString(options.learnerId);
  if (!normalizedLearnerId) {
    options.onItems([]);
    return () => undefined;
  }

  return onSnapshot(
    query(
      collection(firestoreDb, FEEDBACK_COLLECTION),
      where("user", "==", normalizedLearnerId),
    ),
    (snapshot) => {
      options.onItems(
        snapshot.docs
          .map((item) => mapFeedbackSnapshot(item))
          .filter((item): item is ILearnerFeedback => Boolean(item))
          .filter((item) => !item.deletedAt)
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
      );
    },
    (error) => {
      options.onError?.(
        error instanceof Error ? error : new Error("Could not load feedback."),
      );
    },
  );
}

export function useLearnerFeedback(): LearnerFeedbackQuery {
  const learnerId = useLearnerFeedbackStore((state) => state.learnerId);
  const data = useLearnerFeedbackStore((state) => state.items);
  const loading = useLearnerFeedbackStore((state) => state.loading);
  const error = useLearnerFeedbackStore((state) => state.error);
  const applyItems = useLearnerFeedbackStore((state) => state.applyItems);
  const setError = useLearnerFeedbackStore((state) => state.setError);

  const refetch = useCallback(async () => {
    if (!learnerId) {
      return;
    }

    try {
      applyItems(await fetchLearnerFeedbackFromFirestore(learnerId));
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError
          : new Error("Could not load feedback."),
      );
    }
  }, [applyItems, learnerId, setError]);

  return { data, loading, error, refetch };
}

export async function submitLearnerFeedbackToFirestore(
  payload: ICreateLearnerFeedbackPayload,
  learner: IUser,
): Promise<ILearnerFeedback> {
  const learnerId = normalizeString(learner._id);
  const learnerName = normalizeString(learner.name) || "Learner";
  const learnerEmail = normalizeEmail(learner.email);
  const message = normalizeString(payload.message);

  if (!learnerId || !learnerEmail) {
    throw new Error("A valid signed-in learner profile is required.");
  }

  if (message.length < MIN_MESSAGE_LENGTH) {
    throw new Error(
      `Message must be at least ${MIN_MESSAGE_LENGTH} characters.`,
    );
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new Error(
      `Message must be at most ${MAX_MESSAGE_LENGTH} characters.`,
    );
  }

  if (!isValidFeedbackCategory(payload.category)) {
    throw new Error("Feedback category is invalid.");
  }

  const sourcePath = normalizeString(payload.sourcePath);
  if (sourcePath.length > MAX_SOURCE_PATH_LENGTH) {
    throw new Error(
      `Source path must be at most ${MAX_SOURCE_PATH_LENGTH} characters.`,
    );
  }

  const nowIso = new Date().toISOString();

  const docRef = await addDoc(collection(firestoreDb, FEEDBACK_COLLECTION), {
    user: learnerId,
    userName: learnerName,
    userEmail: learnerEmail,
    category: payload.category,
    message,
    ...(sourcePath ? { sourcePath } : {}),
    status: "new",
    messages: [],
    lastLearnerActivityAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    _id: docRef.id,
    user: learnerId,
    userName: learnerName,
    userEmail: learnerEmail,
    category: payload.category,
    message,
    ...(sourcePath ? { sourcePath } : {}),
    status: "new",
    messages: [],
    lastLearnerActivityAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function replyToLearnerFeedbackInFirestore(
  feedbackId: string,
  payload: ICreateFeedbackMessagePayload,
  learner: IUser,
): Promise<void> {
  const body = normalizeString(payload.body);
  if (body.length < MIN_MESSAGE_LENGTH || body.length > MAX_REPLY_LENGTH) {
    throw new Error("Reply must be between 8 and 2000 characters.");
  }

  await updateDoc(doc(firestoreDb, FEEDBACK_COLLECTION, feedbackId), {
    messages: arrayUnion({
      id: crypto.randomUUID(),
      author: "learner",
      authorName: normalizeString(learner.name) || "Learner",
      body,
      createdAt: new Date().toISOString(),
    }),
    lastLearnerActivityAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
}

export async function markLearnerFeedbackReadInFirestore(
  feedbackId: string,
): Promise<void> {
  await updateDoc(doc(firestoreDb, FEEDBACK_COLLECTION, feedbackId), {
    learnerLastReadAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
}

export async function softDeleteLearnerFeedbackInFirestore(
  feedbackId: string,
): Promise<void> {
  await updateDoc(doc(firestoreDb, FEEDBACK_COLLECTION, feedbackId), {
    deletedAt: new Date().toISOString(),
    deletedBy: "learner",
    updatedAt: serverTimestamp(),
  });
}
