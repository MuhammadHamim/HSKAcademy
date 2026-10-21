import {
  type User,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  type IdTokenResult,
} from "firebase/auth";
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { setupFirebaseAuth } from "@/lib/firebase/auth";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

const ADMINS_COLLECTION = "admins";
const USERS_COLLECTION = "users";

export type AdminPanelAccessLevel = "admin" | "manager" | "learner";

export async function requestManagerApproval(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error("Firebase session is missing.");
  }

  const profileRef = doc(firestoreDb, USERS_COLLECTION, user.uid);
  await runTransaction(firestoreDb, async (transaction) => {
    const snapshot = await transaction.get(profileRef);
    if (!snapshot.exists()) {
      throw new Error("Learner profile not found.");
    }

    const data = snapshot.data();
    if (data.managerStatus === "approved") {
      throw new Error("Manager access is already approved.");
    }

    const previousRequest = data.managerAccessRequestedAt;
    const now = new Date();
    const previousDate =
      previousRequest && typeof previousRequest.toDate === "function"
        ? previousRequest.toDate()
        : null;
    const sameDay =
      previousDate instanceof Date &&
      previousDate.getUTCFullYear() === now.getUTCFullYear() &&
      previousDate.getUTCMonth() === now.getUTCMonth() &&
      previousDate.getUTCDate() === now.getUTCDate();
    const previousCount = sameDay
      ? Number(data.managerAccessRequestCount ?? 0)
      : 0;
    if (previousCount >= 2) {
      throw new Error(
        "You can request manager approval at most twice per day.",
      );
    }

    transaction.update(profileRef, {
      managerStatus: "pending",
      managerAccessRequestedAt: serverTimestamp(),
      managerAccessRequestCount: previousCount + 1,
      updatedAt: serverTimestamp(),
    });
  });
}

function normalizeAdminRoleClaim(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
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

export async function resolveAdminPanelAccess(): Promise<{
  accessLevel: AdminPanelAccessLevel;
  user: User;
}> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error("Firebase session is missing.");
  }

  const token = await user.getIdTokenResult(true);
  if (isAdminClaimPresent(token)) {
    await ensureAdminProfileExists(user, normalizeEmail(user.email));
    return { accessLevel: "admin", user };
  }

  const profile = await getDoc(doc(firestoreDb, USERS_COLLECTION, user.uid));
  if (!profile.exists()) {
    const email = normalizeEmail(user.email);
    if (!email) {
      throw new Error("A Google account email is required.");
    }

    await setDoc(doc(firestoreDb, USERS_COLLECTION, user.uid), {
      email,
      name:
        normalizeString(user.displayName) || email.split("@")[0] || "Learner",
      role: "learner",
      status: "active",
      managerStatus: "none",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { accessLevel: "learner", user };
  }

  const data = profile.data();
  const status = normalizeString(data.status).toLowerCase();
  const managerStatus = normalizeString(data.managerStatus).toLowerCase();
  if (status !== "active") {
    throw new Error("This learner account is inactive.");
  }

  return {
    accessLevel: managerStatus === "approved" ? "manager" : "learner",
    user,
  };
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

export async function signInAdminPanelWithGoogle(): Promise<{
  accessToken: string;
  accessLevel: AdminPanelAccessLevel;
}> {
  await setupFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await signInWithPopup(firebaseAuth, provider);

  try {
    const access = await resolveAdminPanelAccess();
    const accessToken = await access.user.getIdToken();
    return { accessToken, accessLevel: access.accessLevel };
  } catch (error) {
    await signOut(firebaseAuth).catch(() => undefined);
    throw error;
  }
}

export async function signInAdminPanelWithFirebase(payload: {
  email: string;
  password: string;
}): Promise<{
  accessToken: string;
  accessLevel: AdminPanelAccessLevel;
}> {
  await setupFirebaseAuth();
  await signInWithEmailAndPassword(
    firebaseAuth,
    normalizeEmail(payload.email),
    payload.password,
  );

  try {
    const access = await resolveAdminPanelAccess();
    const accessToken = await access.user.getIdToken();
    return { accessToken, accessLevel: access.accessLevel };
  } catch (error) {
    await signOut(firebaseAuth).catch(() => undefined);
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
  if (!firebaseAuth.currentUser) {
    return;
  }

  await signOut(firebaseAuth).catch(() => {
    // Ignore transient sign-out failures.
  });
}
