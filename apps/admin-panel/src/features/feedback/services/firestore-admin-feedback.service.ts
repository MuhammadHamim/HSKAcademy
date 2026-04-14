import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackStatus,
  type ILearnerFeedback,
  type IUpdateFeedbackStatusPayload,
  type PaginationMeta,
} from "@repo/types";
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type QueryConstraint,
} from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

const FEEDBACK_COLLECTION = "feedback";
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 300;
const MAX_NOTE_LENGTH = 1200;

type FirestoreFeedback = {
  user?: unknown;
  userName?: unknown;
  userEmail?: unknown;
  category?: unknown;
  message?: unknown;
  sourcePath?: unknown;
  status?: unknown;
  adminNote?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

type AdminFeedbackQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value: unknown): string {
  return normalizeString(value).toLowerCase();
}

function normalizeTimestamp(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return fallbackIso;
}

function normalizeCategory(value: unknown): FeedbackCategory | null {
  const normalized = normalizeString(value).toLowerCase();
  if ((FEEDBACK_CATEGORIES as readonly string[]).includes(normalized)) {
    return normalized as FeedbackCategory;
  }

  return null;
}

function normalizeStatus(value: unknown): FeedbackStatus {
  const normalized = normalizeString(value).toLowerCase();
  if ((FEEDBACK_STATUSES as readonly string[]).includes(normalized)) {
    return normalized as FeedbackStatus;
  }

  return "new";
}

function parseStatus(value: unknown): FeedbackStatus | null {
  const normalized = normalizeString(value).toLowerCase();
  if ((FEEDBACK_STATUSES as readonly string[]).includes(normalized)) {
    return normalized as FeedbackStatus;
  }

  return null;
}

function normalizeLimit(value: unknown): number {
  const numeric = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(numeric) || numeric < 1) {
    return DEFAULT_LIMIT;
  }

  return Math.min(MAX_LIMIT, numeric);
}

function normalizePage(value: unknown): number {
  const numeric = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(numeric) || numeric < 1) {
    return 1;
  }

  return numeric;
}

async function ensureFirebaseAdminAccess(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error(
      "Firebase admin session is missing. Sign in again with Firebase-enabled admin access.",
    );
  }

  const token = await user.getIdTokenResult();
  const role = normalizeString(token.claims.role).toLowerCase();
  const isAdmin = role === "admin" || token.claims.admin === true;

  if (!isAdmin) {
    throw new Error(
      "Firebase account is missing admin claim. Assign role=admin (or admin=true) custom claim.",
    );
  }
}

function mapFeedbackDoc(
  docId: string,
  raw: FirestoreFeedback,
): ILearnerFeedback | null {
  const nowIso = new Date().toISOString();

  const userId = normalizeString(raw.user);
  const userName = normalizeString(raw.userName);
  const userEmail = normalizeEmail(raw.userEmail);
  const category = normalizeCategory(raw.category);
  const message = normalizeString(raw.message);

  if (!docId || !userId || !userName || !userEmail || !category || !message) {
    return null;
  }

  const sourcePath = normalizeString(raw.sourcePath);
  const adminNote = normalizeString(raw.adminNote);

  return {
    _id: docId,
    user: userId,
    userName,
    userEmail,
    category,
    message,
    ...(sourcePath ? { sourcePath } : {}),
    status: normalizeStatus(raw.status),
    ...(adminNote ? { adminNote } : {}),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

function matchesSearch(item: ILearnerFeedback, queryText: string): boolean {
  if (!queryText) {
    return true;
  }

  const haystack = [
    item.message,
    item.userName,
    item.userEmail,
    item.sourcePath ?? "",
  ]
    .join("\n")
    .toLowerCase();

  return haystack.includes(queryText);
}

function toMeta(options: {
  total: number;
  page: number;
  limitValue: number;
}): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(options.total / options.limitValue));

  return {
    total: options.total,
    page: options.page,
    limit: options.limitValue,
    totalPages,
    hasMore: options.page < totalPages,
    paginationType: "offset",
  };
}

export async function fetchAdminFeedbackFromFirestore(
  params?: AdminFeedbackQueryParams,
): Promise<{ data: ILearnerFeedback[]; meta: PaginationMeta }> {
  await ensureFirebaseAdminAccess();

  const normalizedCategory = normalizeCategory(params?.category);
  const rawStatus = normalizeString(params?.status);
  const normalizedStatus = rawStatus ? parseStatus(rawStatus) : null;
  const search = normalizeString(params?.search).toLowerCase();
  const limitValue = normalizeLimit(params?.limit);
  const page = normalizePage(params?.page);

  const constraints: QueryConstraint[] = [limit(MAX_LIMIT)];

  if (normalizedCategory) {
    constraints.push(where("category", "==", normalizedCategory));
  }

  if (normalizedStatus) {
    constraints.push(where("status", "==", normalizedStatus));
  }

  const snapshot = await getDocs(
    query(collection(firestoreDb, FEEDBACK_COLLECTION), ...constraints),
  );

  const mappedItems: ILearnerFeedback[] = [];

  for (const item of snapshot.docs) {
    const mapped = mapFeedbackDoc(item.id, item.data() as FirestoreFeedback);
    if (mapped) {
      mappedItems.push(mapped);
    }
  }

  mappedItems.sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );

  const searched = mappedItems.filter((item) => matchesSearch(item, search));
  const offset = (page - 1) * limitValue;

  return {
    data: searched.slice(offset, offset + limitValue),
    meta: toMeta({
      total: searched.length,
      page,
      limitValue,
    }),
  };
}

export async function updateFeedbackStatusInFirestore(
  feedbackId: string,
  payload: IUpdateFeedbackStatusPayload,
): Promise<ILearnerFeedback> {
  await ensureFirebaseAdminAccess();

  const normalizedFeedbackId = normalizeString(feedbackId);
  if (!normalizedFeedbackId) {
    throw new Error("Feedback id is required.");
  }

  const nextStatus = parseStatus(payload.status);
  if (!nextStatus) {
    throw new Error("Feedback status is invalid.");
  }

  const nextAdminNote = normalizeString(payload.adminNote);
  if (nextAdminNote.length > MAX_NOTE_LENGTH) {
    throw new Error(
      `Admin note must be at most ${MAX_NOTE_LENGTH} characters.`,
    );
  }

  const feedbackRef = doc(
    firestoreDb,
    FEEDBACK_COLLECTION,
    normalizedFeedbackId,
  );

  await updateDoc(feedbackRef, {
    status: nextStatus,
    ...(nextAdminNote
      ? {
          adminNote: nextAdminNote,
        }
      : {
          adminNote: "",
        }),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(feedbackRef);
  if (!snapshot.exists()) {
    throw new Error("Feedback not found.");
  }

  const mapped = mapFeedbackDoc(
    snapshot.id,
    snapshot.data() as FirestoreFeedback,
  );
  if (!mapped) {
    throw new Error("Updated feedback payload is invalid.");
  }

  return mapped;
}
