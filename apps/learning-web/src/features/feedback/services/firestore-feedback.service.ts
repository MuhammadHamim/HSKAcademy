import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { FEEDBACK_CATEGORIES } from "@repo/types";
import type {
  FeedbackCategory,
  ICreateLearnerFeedbackPayload,
  ILearnerFeedback,
  IUser,
} from "@repo/types";
import { firestoreDb } from "@/lib/firebase/client";

const FEEDBACK_COLLECTION = "feedback";
const MIN_MESSAGE_LENGTH = 8;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_SOURCE_PATH_LENGTH = 180;

function isValidFeedbackCategory(value: string): value is FeedbackCategory {
  return (FEEDBACK_CATEGORIES as readonly string[]).includes(value);
}

function normalizeString(value: string | undefined | null): string {
  return (value ?? "").trim();
}

function normalizeEmail(value: string | undefined | null): string {
  return normalizeString(value).toLowerCase();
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
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
