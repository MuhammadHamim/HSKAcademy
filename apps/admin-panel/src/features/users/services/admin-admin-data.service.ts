import type { IUser, PaginationMeta, UserStatus } from "@repo/types";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

const ADMINS_COLLECTION = "admins";
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

type AdminProfilesQueryParams = Record<
  string,
  string | number | boolean | undefined
>;

type FirestoreAdminProfile = {
  email?: unknown;
  name?: unknown;
  role?: unknown;
  status?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

export type CreateAdminProfilePayload = {
  uid: string;
  email: string;
  name: string;
  status?: UserStatus;
};

export type UpdateAdminProfilePayload = {
  email?: string;
  name?: string;
  status?: UserStatus;
};

export type AdminProfilesResponse = {
  data: IUser[];
  meta: PaginationMeta;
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

function normalizeStatus(value: unknown): UserStatus {
  return value === "inactive" ? "inactive" : "active";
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

function mapAdminProfile(docId: string, raw: FirestoreAdminProfile): IUser | null {
  const nowIso = new Date().toISOString();
  const email = normalizeEmail(raw.email);
  const name = normalizeString(raw.name);

  if (!docId || !email || !name) {
    return null;
  }

  return {
    _id: docId,
    email,
    name,
    role: "admin",
    status: normalizeStatus(raw.status),
    createdAt: normalizeTimestamp(raw.createdAt, nowIso),
    updatedAt: normalizeTimestamp(raw.updatedAt, nowIso),
  };
}

function matchesFilters(item: IUser, params?: AdminProfilesQueryParams): boolean {
  const statusFilter = normalizeString(params?.status);
  const search = normalizeString(params?.search).toLowerCase();

  if (statusFilter && item.status !== statusFilter) {
    return false;
  }

  if (!search) {
    return true;
  }

  return `${item.name}\n${item.email}\n${item._id}`.toLowerCase().includes(search);
}

function toMeta(total: number, page: number, limitValue: number): PaginationMeta {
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

export async function fetchAdminProfilesData(
  _accessToken?: string,
  params?: AdminProfilesQueryParams,
): Promise<AdminProfilesResponse> {
  await ensureFirebaseAdminAccess();

  const snapshot = await getDocs(query(collection(firestoreDb, ADMINS_COLLECTION)));

  const mapped: IUser[] = [];

  for (const item of snapshot.docs) {
    const normalized = mapAdminProfile(
      item.id,
      item.data() as FirestoreAdminProfile,
    );

    if (normalized && matchesFilters(normalized, params)) {
      mapped.push(normalized);
    }
  }

  mapped.sort((left, right) => {
    const leftCreated = Date.parse(left.createdAt ?? "");
    const rightCreated = Date.parse(right.createdAt ?? "");

    if (Number.isFinite(leftCreated) && Number.isFinite(rightCreated)) {
      return rightCreated - leftCreated;
    }

    return left.name.localeCompare(right.name);
  });

  const page = normalizePage(params?.page);
  const limitValue = normalizeLimit(params?.limit);
  const offset = (page - 1) * limitValue;

  return {
    data: mapped.slice(offset, offset + limitValue),
    meta: toMeta(mapped.length, page, limitValue),
  };
}

export async function createAdminProfileData(
  payload: CreateAdminProfilePayload,
  _accessToken?: string,
): Promise<IUser> {
  await ensureFirebaseAdminAccess();

  const uid = normalizeString(payload.uid);
  const email = normalizeEmail(payload.email);
  const name = normalizeString(payload.name);
  const status = normalizeStatus(payload.status);

  if (!uid || !email || !name) {
    throw new Error("uid, name and email are required.");
  }

  const profileRef = doc(firestoreDb, ADMINS_COLLECTION, uid);
  const existing = await getDoc(profileRef);
  if (existing.exists()) {
    throw new Error("Admin profile already exists for this Firebase UID.");
  }

  await setDoc(profileRef, {
    email,
    name,
    role: "admin",
    status,
    tokenVersion: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const nowIso = new Date().toISOString();

  return {
    _id: uid,
    email,
    name,
    role: "admin",
    status,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function updateAdminProfileData(
  adminId: string,
  payload: UpdateAdminProfilePayload,
  _accessToken?: string,
): Promise<IUser> {
  await ensureFirebaseAdminAccess();

  const normalizedAdminId = normalizeString(adminId);
  if (!normalizedAdminId) {
    throw new Error("Admin id is required.");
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
    updates.status = normalizeStatus(payload.status);
  }

  const profileRef = doc(firestoreDb, ADMINS_COLLECTION, normalizedAdminId);
  await updateDoc(profileRef, updates);

  const snapshot = await getDoc(profileRef);
  if (!snapshot.exists()) {
    throw new Error("Admin profile not found.");
  }

  const mapped = mapAdminProfile(
    snapshot.id,
    snapshot.data() as FirestoreAdminProfile,
  );

  if (!mapped) {
    throw new Error("Updated admin profile is invalid.");
  }

  return mapped;
}

export async function deleteAdminProfileData(
  adminId: string,
  _accessToken?: string,
): Promise<null> {
  await ensureFirebaseAdminAccess();

  const normalizedAdminId = normalizeString(adminId);
  if (!normalizedAdminId) {
    throw new Error("Admin id is required.");
  }

  await deleteDoc(doc(firestoreDb, ADMINS_COLLECTION, normalizedAdminId));
  return null;
}
