import {
  type User,
  signInWithEmailAndPassword,
  signOut,
  type IdTokenResult,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { setupFirebaseAuth } from "@/lib/firebase/auth";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

const ADMINS_COLLECTION = "admins";

function normalizeMode(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizeAdminRoleClaim(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function readEnvString(name: string, legacyName?: string): string {
  const env = import.meta.env as Record<string, unknown>;
  const value = env[name];
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (legacyName) {
    const legacyValue = env[legacyName];
    if (typeof legacyValue === "string" && legacyValue.trim()) {
      return legacyValue.trim();
    }
  }

  return "";
}

function toDisplayName(user: User, fallbackEmail: string): string {
  const normalized =
    typeof user.displayName === "string" ? user.displayName.trim() : "";
  return normalized || fallbackEmail;
}

function isAdminClaimPresent(token: IdTokenResult): boolean {
  const roleClaim = normalizeAdminRoleClaim(token.claims.role);
  const adminBooleanClaim = token.claims.admin;

  return roleClaim === "admin" || adminBooleanClaim === true;
}

function isFirestorePermissionError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const code = (error as { code?: unknown }).code;
  if (code === "permission-denied") {
    return true;
  }

  const message =
    (error as { message?: unknown }).message ??
    (error as { toString?: () => string }).toString?.();

  if (typeof message !== "string") {
    return false;
  }

  const normalized = message.toLowerCase();
  return (
    normalized.includes("missing or insufficient permissions") ||
    normalized.includes("permission-denied")
  );
}

async function ensureAdminProfileExists(
  user: User,
  email: string,
): Promise<void> {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail) {
    throw new Error(
      "Admin email is required to validate admins collection mapping.",
    );
  }

  const adminProfileRef = doc(firestoreDb, ADMINS_COLLECTION, user.uid);
  const adminProfileSnapshot = await getDoc(adminProfileRef);
  if (adminProfileSnapshot.exists()) {
    const profileEmail = normalizeEmail(adminProfileSnapshot.get("email"));
    if (!profileEmail || profileEmail === normalizedEmail) {
      return;
    }

    throw new Error(
      `Firebase admin profile email mismatch in admins/${user.uid}. Expected ${normalizedEmail}, found ${profileEmail}.`,
    );
  }

  if (user.email && normalizeEmail(user.email) === normalizedEmail) {
    return;
  }

  throw new Error(
    `Firebase admin profile is missing in admins/${user.uid}. Re-run admin seed to create Firestore admins profile for this account.`,
  );
}

export function isFirebaseAdminDataSourceEnabled(): boolean {
  const mode = normalizeMode(
    readEnvString("APP_ADMIN_DATA_SOURCE", "VITE_ADMIN_DATA_SOURCE"),
  );
  return mode !== "backend" && mode !== "legacy";
}

async function ensureFirebaseAdminClaimsAndProfile(
  email: string,
): Promise<{ user: User; token: IdTokenResult }> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error("Firebase admin session was not established.");
  }

  const token = await user.getIdTokenResult(true);
  if (!isAdminClaimPresent(token)) {
    await signOut(firebaseAuth).catch(() => {
      // Best effort cleanup when role claims are invalid.
    });

    throw new Error(
      "Firebase admin role claim is missing. Assign role=admin (or admin=true) custom claim for this account.",
    );
  }

  try {
    await ensureAdminProfileExists(user, email);
  } catch (error) {
    // Allow claim-based login when Firestore profile lookup is blocked by rules/project mismatch.
    if (isFirestorePermissionError(error)) {
      return { user, token };
    }

    throw error;
  }

  return { user, token };
}

export async function signInAdminWithFirebase(payload: {
  email: string;
  password: string;
}): Promise<{
  accessToken: string;
  user: {
    _id: string;
    email: string;
    name: string;
    role: "admin";
    status: "active";
    tokenVersion: number;
  };
}> {
  await setupFirebaseAuth();

  const normalizedEmail = normalizeEmail(payload.email);
  if (!normalizedEmail) {
    throw new Error("Admin email is required.");
  }

  await signInWithEmailAndPassword(
    firebaseAuth,
    normalizedEmail,
    payload.password,
  );

  try {
    const { user, token } =
      await ensureFirebaseAdminClaimsAndProfile(normalizedEmail);

    return {
      accessToken: token.token,
      user: {
        _id: user.uid,
        email: normalizedEmail,
        name: toDisplayName(user, normalizedEmail),
        role: "admin",
        status: "active",
        tokenVersion: 0,
      },
    };
  } catch (error) {
    await signOut(firebaseAuth).catch(() => {
      // Best effort cleanup when admin profile verification fails.
    });
    throw error;
  }
}

export async function getAdminFirebaseAccessToken(
  forceRefresh = false,
): Promise<string> {
  await setupFirebaseAuth();

  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error("Firebase admin session is missing.");
  }

  const token = await user.getIdToken(forceRefresh);
  if (!token.trim()) {
    throw new Error("Unable to resolve Firebase admin access token.");
  }

  return token;
}

export async function syncAdminFirebaseSession(payload: {
  email: string;
  password: string;
}): Promise<void> {
  await signInAdminWithFirebase(payload);
}

export async function clearAdminFirebaseSession(): Promise<void> {
  if (!isFirebaseAdminDataSourceEnabled()) {
    return;
  }

  if (!firebaseAuth.currentUser) {
    return;
  }

  await signOut(firebaseAuth).catch(() => {
    // Ignore transient sign-out failures.
  });
}
