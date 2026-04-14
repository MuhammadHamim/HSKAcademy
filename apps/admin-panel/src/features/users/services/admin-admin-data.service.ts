import type { IUser, PaginationMeta, UserStatus } from "@repo/types";
import { apiClient } from "@repo/queries";
import { Timestamp, collection, getDocs, query } from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";
import { getAdminFirebaseAccessToken } from "@/features/auth/services/firebase-admin-auth.service";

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
  email: string;
  name: string;
  password: string;
  status?: UserStatus;
};

export type UpdateAdminProfilePayload = {
  email?: string;
  name?: string;
  password?: string;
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

function normalizeAccessToken(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

async function resolveAccessToken(accessToken?: string): Promise<string> {
  const token = normalizeAccessToken(accessToken);
  if (token) {
    return token;
  }

  return getAdminFirebaseAccessToken();
}

async function createAuthHeaders(accessToken?: string) {
  const token = await resolveAccessToken(accessToken);
  return {
    Authorization: `Bearer ${token}`,
  };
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

function mapAdminProfile(
  docId: string,
  raw: FirestoreAdminProfile,
): IUser | null {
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

function matchesFilters(
  item: IUser,
  params?: AdminProfilesQueryParams,
): boolean {
  const statusFilter = normalizeString(params?.status);
  const search = normalizeString(params?.search).toLowerCase();

  if (statusFilter && item.status !== statusFilter) {
    return false;
  }

  if (!search) {
    return true;
  }

  return `${item.name}\n${item.email}\n${item._id}`
    .toLowerCase()
    .includes(search);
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

export async function fetchAdminProfilesData(
  _accessToken?: string,
  params?: AdminProfilesQueryParams,
): Promise<AdminProfilesResponse> {
  await ensureFirebaseAdminAccess();

  const snapshot = await getDocs(
    query(collection(firestoreDb, ADMINS_COLLECTION)),
  );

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
  accessToken?: string,
): Promise<IUser> {
  const email = normalizeEmail(payload.email);
  const name = normalizeString(payload.name);
  const password = normalizeString(payload.password);
  const status = normalizeStatus(payload.status);

  if (!email || !name || !password) {
    throw new Error("name, email and password are required.");
  }

  const response = await apiClient.post<{ data: IUser }>(
    "/admin/firebase-admins",
    {
      email,
      name,
      password,
      status,
    },
    {
      headers: await createAuthHeaders(accessToken),
    },
  );

  return response.data.data;
}

export async function updateAdminProfileData(
  adminId: string,
  payload: UpdateAdminProfilePayload,
  accessToken?: string,
): Promise<IUser> {
  const normalizedAdminId = normalizeString(adminId);
  if (!normalizedAdminId) {
    throw new Error("Admin id is required.");
  }

  const nextPayload: UpdateAdminProfilePayload = {};

  if (payload.name !== undefined) {
    const name = normalizeString(payload.name);
    if (!name) {
      throw new Error("Name is required.");
    }
    nextPayload.name = name;
  }

  if (payload.email !== undefined) {
    const email = normalizeEmail(payload.email);
    if (!email) {
      throw new Error("Email is required.");
    }
    nextPayload.email = email;
  }

  if (payload.password !== undefined) {
    const password = normalizeString(payload.password);
    if (!password) {
      throw new Error("Password cannot be empty.");
    }
    nextPayload.password = password;
  }

  if (payload.status !== undefined) {
    nextPayload.status = normalizeStatus(payload.status);
  }

  const response = await apiClient.patch<{ data: IUser }>(
    `/admin/firebase-admins/${normalizedAdminId}`,
    nextPayload,
    {
      headers: await createAuthHeaders(accessToken),
    },
  );

  return response.data.data;
}

export async function deleteAdminProfileData(
  adminId: string,
  accessToken?: string,
): Promise<null> {
  const normalizedAdminId = normalizeString(adminId);
  if (!normalizedAdminId) {
    throw new Error("Admin id is required.");
  }

  await apiClient.delete<{ data: null }>(
    `/admin/firebase-admins/${normalizedAdminId}`,
    {
      headers: await createAuthHeaders(accessToken),
    },
  );

  return null;
}
