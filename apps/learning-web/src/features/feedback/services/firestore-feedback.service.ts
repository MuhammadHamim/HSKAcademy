import { useEffect, useState } from "react";
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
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

const FEEDBACK_COLLECTION = "feedback";
const MIN_MESSAGE_LENGTH = 8;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_SOURCE_PATH_LENGTH = 180;
const MAX_REPLY_LENGTH = 2000;

export type LearnerFeedbackQuery = {
  data: ILearnerFeedback[];
  loading: boolean;
  error: Error | null;
};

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
        authorName: normalizeString(
          typeof message.authorName === "string" ? message.authorName : undefined,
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

  if (!user || !userName || !userEmail || !message || !isValidFeedbackCategory(category)) {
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
    ...(normalizeString(data.sourcePath) ? { sourcePath: normalizeString(data.sourcePath) } : {}),
    status: normalizeStatus(data.status),
    ...(adminNote ? { adminNote } : {}),
    messages: normalizeMessages(data.messages),
    ...(deletedAt ? { deletedAt } : {}),
    ...(data.deletedBy === "admin" || data.deletedBy === "learner"
      ? { deletedBy: data.deletedBy }
      : {}),
    createdAt:
      typeof data.createdAt === "string" ? data.createdAt : nowIso,
    updatedAt:
      typeof data.updatedAt === "string" ? data.updatedAt : nowIso,
  };
}

export function useLearnerFeedback(learnerId: string): LearnerFeedbackQuery {
  const [data, setData] = useState<ILearnerFeedback[]>([]);
  const [loading, setLoading] = useState(Boolean(learnerId));
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!learnerId) {
      setData([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const feedbackQuery = query(
      collection(firestoreDb, FEEDBACK_COLLECTION),
      where("user", "==", learnerId),
    );

    return onSnapshot(
      feedbackQuery,
      (snapshot) => {
        const next = snapshot.docs
          .map((item) => mapFeedbackSnapshot(item))
          .filter((item): item is ILearnerFeedback => Boolean(item))
          .filter((item) => !item.deletedAt)
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        setData(next);
        setError(null);
        setLoading(false);
      },
      (snapshotError) => {
        setError(snapshotError);
        setLoading(false);
      },
    );
  }, [learnerId]);

  return { data, loading, error };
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
