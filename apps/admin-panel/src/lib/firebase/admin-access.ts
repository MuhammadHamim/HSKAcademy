import { doc, getDoc } from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

const ADMIN_ACCESS_CACHE_WINDOW_MS = 30_000;

type AdminAccessCacheEntry = {
  uid: string;
  expiresAtMs: number;
};

let adminAccessCache: AdminAccessCacheEntry | null = null;

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseTokenExpirationMs(value: unknown): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const parsedMs = Date.parse(value);
  return Number.isFinite(parsedMs) ? parsedMs : null;
}

function primeAdminAccessCache(uid: string, tokenExpirationMs?: number | null) {
  const now = Date.now();
  const maxWindowExpiry = now + ADMIN_ACCESS_CACHE_WINDOW_MS;
  const tokenSafeExpiry =
    typeof tokenExpirationMs === "number" && Number.isFinite(tokenExpirationMs)
      ? tokenExpirationMs - 5_000
      : maxWindowExpiry;
  const expiresAtMs = Math.max(
    now + 1_000,
    Math.min(maxWindowExpiry, tokenSafeExpiry),
  );

  adminAccessCache = {
    uid,
    expiresAtMs,
  };
}

export async function ensureFirebaseFullAdminAccess(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error(
      "Firebase admin session is missing. Sign in again with Firebase-enabled admin access.",
    );
  }

  const token = await user.getIdTokenResult();
  const role = normalizeString(token.claims.role).toLowerCase();
  if (role === "admin" || token.claims.admin === true) {
    return;
  }

  const adminProfileSnapshot = await getDoc(
    doc(firestoreDb, "admins", user.uid),
  );
  if (adminProfileSnapshot.exists()) {
    return;
  }

  throw new Error(
    "Only an administrator can send or manage direct learner messages.",
  );
}

export async function ensureFirebaseAdminAccess(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    adminAccessCache = null;
    throw new Error(
      "Firebase admin session is missing. Sign in again with Firebase-enabled admin access.",
    );
  }

  const now = Date.now();
  if (
    adminAccessCache &&
    adminAccessCache.uid === user.uid &&
    adminAccessCache.expiresAtMs > now
  ) {
    return;
  }

  const token = await user.getIdTokenResult();
  const role = normalizeString(token.claims.role).toLowerCase();
  const isAdmin = role === "admin" || token.claims.admin === true;

  if (isAdmin) {
    primeAdminAccessCache(
      user.uid,
      parseTokenExpirationMs(token.expirationTime),
    );
    return;
  }

  const adminProfileSnapshot = await getDoc(
    doc(firestoreDb, "admins", user.uid),
  );
  if (adminProfileSnapshot.exists()) {
    primeAdminAccessCache(user.uid);
    return;
  }

  const learnerProfileSnapshot = await getDoc(
    doc(firestoreDb, "users", user.uid),
  );
  if (
    learnerProfileSnapshot.exists() &&
    learnerProfileSnapshot.data().managerStatus === "approved" &&
    learnerProfileSnapshot.data().status === "active"
  ) {
    primeAdminAccessCache(user.uid);
    return;
  }

  adminAccessCache = null;

  throw new Error(
    "Firebase account is missing admin authorization. Assign role=admin (or admin=true) custom claim, or ensure admins/{uid} profile exists.",
  );
}
