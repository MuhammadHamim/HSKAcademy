import type {
  ICreateLearnerPayload,
  IUpdateLearnerPayload,
  IUser,
  ManagerStatus,
  PaginationMeta,
  ThemePreference,
  UserStatus,
} from "@repo/types";
import { apiClient } from "@repo/queries";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { ensureFirebaseAdminAccess } from "@/lib/firebase/admin-access";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";
import { getAdminFirebaseAccessToken } from "@/features/auth/services/firebase-admin-auth.service";

const USERS_COLLECTION = "users";
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 300;

type AdminUsersQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

type AdminUsersResponse = {
  data: IUser[];
  meta?: PaginationMeta;
};

type FirestoreUser = {
  email?: unknown;
  name?: unknown;
  role?: unknown;
  status?: unknown;
  themePreference?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  managerStatus?: unknown;
  managerAccessRequestedAt?: unknown;
  managerAccessApprovedAt?: unknown;
  managerAccessApprovedBy?: unknown;
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value: unknown): string {
  return normalizeString(value).toLowerCase();
}

function normalizeInteger(value: unknown): number | null {
  const numeric =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) {
    return null;
  }

  return numeric;
}

function normalizePage(value: unknown): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 1) {
    return 1;
  }

  return parsed;
}

function normalizeLimit(value: unknown): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 1) {
    return DEFAULT_LIMIT;
  }

  return Math.min(parsed, MAX_LIMIT);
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

function normalizeStatus(value: unknown): UserStatus {
  return value === "inactive" ? "inactive" : "active";
}

function normalizeManagerStatus(value: unknown): ManagerStatus {
  return value === "pending" || value === "approved" || value === "revoked"
    ? value
    : "none";
}

function normalizeThemePreference(value: unknown): ThemePreference | undefined {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }

  return undefined;
}

function mapLearnerDoc(docId: string, raw: FirestoreUser): IUser | null {
  const nowIso = new Date().toISOString();

  const email = normalizeEmail(raw.email);
  const name = normalizeString(raw.name);
  const role = normalizeString(raw.role);

  if (!docId || !email || !name) {
    return null;
  }

  if (role && role !== "learner") {
    return null;
  }

  const managerStatus = normalizeManagerStatus(raw.managerStatus);
  return {
    _id: docId,
    email,
    name,
    role: "learner",
    status: normalizeStatus(raw.status),
    managerStatus,
    ...(managerStatus === "pending" && raw.managerAccessRequestedAt
      ? {
          managerAccessRequestedAt: normalizeTimestamp(
            raw.managerAccessRequestedAt,
            nowIso,
          ),
        }
      : {}),
    ...(managerStatus === "approved" && raw.managerAccessApprovedAt
      ? {
          managerAccessApprovedAt: normalizeTimestamp(
            raw.managerAccessApprovedAt,
            nowIso,
          ),
        }
      : {}),
    ...(normalizeString(raw.managerAccessApprovedBy)
      ? {
          managerAccessApprovedBy: normalizeString(raw.managerAccessApprovedBy),
        }
      : {}),
    ...(normalizeThemePreference(raw.themePreference)
      ? { themePreference: normalizeThemePreference(raw.themePreference) }
      : {}),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

function matchesLearnerFilters(
  item: IUser,
  params?: AdminUsersQueryParams,
): boolean {
  const statusFilter = normalizeString(params?.status);
  const search = normalizeString(params?.search).toLowerCase();

  if (statusFilter && item.status !== statusFilter) {
    return false;
  }

  if (!search) {
    return true;
  }

  return `${item.name}\n${item.email}`.toLowerCase().includes(search);
}

function sortLearners(items: IUser[], params?: AdminUsersQueryParams): IUser[] {
  const sort = normalizeString(params?.sort);

  const sorted = [...items];
  sorted.sort((left, right) => {
    const leftCreated = Date.parse(left.createdAt ?? "");
    const rightCreated = Date.parse(right.createdAt ?? "");

    if (Number.isFinite(leftCreated) && Number.isFinite(rightCreated)) {
      if (sort === "createdAt") {
        return leftCreated - rightCreated;
      }

      return rightCreated - leftCreated;
    }

    return left.name.localeCompare(right.name);
  });

  return sorted;
}

function toMeta(
  total: number,
  page: number,
  limitValue: number,
): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limitValue));

  return {
    total,
    page,
    limit: limitValue,
    totalPages,
    hasMore: page < totalPages,
    paginationType: "offset",
  };
}

async function fetchAdminLearnersFromFirestore(
  params?: AdminUsersQueryParams,
): Promise<AdminUsersResponse> {
  await ensureFirebaseAdminAccess();

  const snapshot = await getDocs(
    query(collection(firestoreDb, USERS_COLLECTION)),
  );

  const mapped: IUser[] = [];

  for (const item of snapshot.docs) {
    const normalized = mapLearnerDoc(item.id, item.data() as FirestoreUser);
    if (normalized && matchesLearnerFilters(normalized, params)) {
      mapped.push(normalized);
    }
  }

  const sorted = sortLearners(mapped, params);

  const page = normalizePage(params?.page);
  const limitValue = normalizeLimit(params?.limit);
  const offset = (page - 1) * limitValue;

  return {
    data: sorted.slice(offset, offset + limitValue),
    meta: toMeta(sorted.length, page, limitValue),
  };
}

async function updateLearnerInFirestore(
  learnerId: string,
  payload: IUpdateLearnerPayload,
): Promise<IUser> {
  await ensureFirebaseAdminAccess();

  const normalizedLearnerId = normalizeString(learnerId);
  if (!normalizedLearnerId) {
    throw new Error("Learner id is required.");
  }

  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (payload.name !== undefined) {
    const name = normalizeString(payload.name);
    if (!name) {
      throw new Error("Name is required.");
    }

    updates.name = name;
  }

  if (payload.email !== undefined) {
    const email = normalizeEmail(payload.email);
    if (!email) {
      throw new Error("Email is required.");
    }

    updates.email = email;
  }

  if (payload.status !== undefined) {
    updates.status = payload.status === "inactive" ? "inactive" : "active";
  }

  const userRef = doc(firestoreDb, USERS_COLLECTION, normalizedLearnerId);
  await updateDoc(userRef, updates);

  const snapshot = await getDoc(userRef);
  if (!snapshot.exists()) {
    throw new Error("Learner not found.");
  }

  const mapped = mapLearnerDoc(snapshot.id, snapshot.data() as FirestoreUser);
  if (!mapped) {
    throw new Error("Updated learner payload is invalid.");
  }

  return mapped;
}

export async function fetchAdminLearnersData(
  _accessToken?: string,
  params?: AdminUsersQueryParams,
): Promise<AdminUsersResponse> {
  return fetchAdminLearnersFromFirestore(params);
}

export async function createAdminLearnerData(
  payload: ICreateLearnerPayload,
  _accessToken?: string,
): Promise<IUser> {
  await ensureFirebaseAdminAccess();

  const name = normalizeString(payload.name);
  const email = normalizeEmail(payload.email);

  if (!name || !email) {
    throw new Error("Name and email are required.");
  }

  const password = normalizeString(payload.password);
  if (password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  const token =
    normalizeString(_accessToken) || (await getAdminFirebaseAccessToken());
  const response = await apiClient.post<{ data: IUser }>(
    "/admin/firebase-admins/learners",
    { name, email, password },
    { headers: { Authorization: `Bearer ${token}` } },
  );

  return response.data.data;
}

export async function updateAdminLearnerData(
  learnerId: string,
  payload: IUpdateLearnerPayload,
  _accessToken?: string,
): Promise<IUser> {
  const hasPasswordMutation =
    typeof payload.password === "string" && payload.password.trim().length > 0;

  if (hasPasswordMutation) {
    throw new Error(
      "Password updates require a Firebase Admin user-management flow and are not available in this panel yet.",
    );
  }

  return updateLearnerInFirestore(learnerId, payload);
}

export async function deleteAdminLearnerData(
  learnerId: string,
  _accessToken?: string,
): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedLearnerId = normalizeString(learnerId);
  if (!normalizedLearnerId) {
    throw new Error("Learner id is required.");
  }

  await deleteDoc(doc(firestoreDb, USERS_COLLECTION, normalizedLearnerId));
  return null;
}

export async function setLearnerManagerStatusData(
  learnerId: string,
  status: "approved" | "revoked",
): Promise<IUser> {
  await ensureFirebaseAdminAccess();
  const normalizedLearnerId = normalizeString(learnerId);
  if (!normalizedLearnerId) {
    throw new Error("Learner id is required.");
  }

  const profileRef = doc(firestoreDb, USERS_COLLECTION, normalizedLearnerId);
  await updateDoc(profileRef, {
    managerStatus: status,
    ...(status === "approved"
      ? {
          managerAccessApprovedAt: serverTimestamp(),
          managerAccessApprovedBy: firebaseAuth.currentUser?.uid ?? "",
        }
      : {}),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(profileRef);
  const mapped = snapshot.exists()
    ? mapLearnerDoc(snapshot.id, snapshot.data() as FirestoreUser)
    : null;
  if (!mapped) {
    throw new Error("Updated learner payload is invalid.");
  }
  return mapped;
}
