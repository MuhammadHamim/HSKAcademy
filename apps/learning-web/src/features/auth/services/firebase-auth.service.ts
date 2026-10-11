import type {
  ChineseFontPreference,
  IUser,
  ThemePreference,
  UserStatus,
} from "@repo/types";
import {
  type ActionCodeSettings,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type User,
} from "firebase/auth";
import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

const USERS_COLLECTION = "users";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGIN_PASSWORD_MIN_LENGTH = 6;
const REGISTER_PASSWORD_MIN_LENGTH = 8;
const RESET_PASSWORD_MIN_LENGTH = 8;
const NAME_MIN_LENGTH = 2;
const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
const DEFAULT_CHINESE_FONT_PREFERENCE: ChineseFontPreference = "default";
const PASSWORD_RESET_PATH = "/login/reset-password";

type FirestoreUserProfile = {
  email?: unknown;
  name?: unknown;
  role?: unknown;
  status?: unknown;
  themePreference?: unknown;
  chineseFontPreference?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

type FirebaseErrorLike = {
  code?: unknown;
};

export type LearnerAuthSession = {
  accessToken: string;
  user: IUser;
};

export const LEARNER_ACCOUNT_INACTIVE_ERROR = "Learner account is inactive.";

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

function getFirebaseErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) {
    return null;
  }

  const code = (error as FirebaseErrorLike).code;
  return typeof code === "string" ? code : null;
}

function buildResetContinueUrl(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const origin = window.location.origin;
  if (!origin) {
    return null;
  }

  return `${origin}${PASSWORD_RESET_PATH}`;
}

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeEmail(value: unknown): string {
  return normalizeString(value, "").toLowerCase();
}

function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}

function ensureValidEmail(value: unknown): string {
  const normalized = normalizeEmail(value);
  if (!isValidEmail(normalized)) {
    throw new Error("Email is invalid.");
  }

  return normalized;
}

function ensurePasswordLength(password: string, minLength: number): void {
  if (password.length < minLength) {
    throw new Error(`Password must be at least ${minLength} characters.`);
  }
}

function ensureLearnerName(name: string): string {
  const normalized = name.trim();
  if (normalized.length < NAME_MIN_LENGTH) {
    throw new Error(`Name must be at least ${NAME_MIN_LENGTH} characters.`);
  }

  return normalized;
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

function hasValidTimestamp(value: unknown): boolean {
  if (value instanceof Timestamp || value instanceof Date) {
    return true;
  }

  if (typeof value === "string") {
    return !Number.isNaN(new Date(value).getTime());
  }

  return false;
}

function normalizeStatus(value: unknown): UserStatus {
  return value === "inactive" ? "inactive" : "active";
}

function normalizeThemePreference(value: unknown): ThemePreference {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }

  return DEFAULT_THEME_PREFERENCE;
}

function normalizeChineseFontPreference(
  value: unknown,
): ChineseFontPreference {
  return value === "simsun" ? "simsun" : DEFAULT_CHINESE_FONT_PREFERENCE;
}

export async function fetchLearnerChineseFontPreferenceFromFirestore(
  userId: string,
): Promise<{ font: ChineseFontPreference }> {
  const normalizedUserId = normalizeString(userId, "");
  if (!normalizedUserId) {
    return { font: DEFAULT_CHINESE_FONT_PREFERENCE };
  }

  const profileRef = doc(firestoreDb, USERS_COLLECTION, normalizedUserId);
  const snapshot = await getDoc(profileRef);
  if (!snapshot.exists()) {
    return { font: DEFAULT_CHINESE_FONT_PREFERENCE };
  }

  const profile = snapshot.data() as FirestoreUserProfile;
  return {
    font: normalizeChineseFontPreference(profile.chineseFontPreference),
  };
}

export async function updateLearnerChineseFontPreferenceInFirestore(
  userId: string,
  font: ChineseFontPreference,
): Promise<{ font: ChineseFontPreference }> {
  const normalizedUserId = normalizeString(userId, "");
  if (!normalizedUserId) {
    throw new Error("User is required.");
  }

  const profileRef = doc(firestoreDb, USERS_COLLECTION, normalizedUserId);
  const snapshot = await getDoc(profileRef);
  if (!snapshot.exists()) {
    throw new Error("Learner profile not found.");
  }

  const normalizedFont = normalizeChineseFontPreference(font);
  await setDoc(
    profileRef,
    {
      chineseFontPreference: normalizedFont,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return { font: normalizedFont };
}

export async function fetchLearnerThemePreferenceFromFirestore(
  userId: string,
): Promise<{ theme: ThemePreference }> {
  const normalizedUserId = normalizeString(userId, "");
  if (!normalizedUserId) {
    return { theme: DEFAULT_THEME_PREFERENCE };
  }

  const profileRef = doc(firestoreDb, USERS_COLLECTION, normalizedUserId);
  const snapshot = await getDoc(profileRef);
  if (!snapshot.exists()) {
    return { theme: DEFAULT_THEME_PREFERENCE };
  }

  const profile = snapshot.data() as FirestoreUserProfile;
  return {
    theme: normalizeThemePreference(profile.themePreference),
  };
}

export async function updateLearnerThemePreferenceInFirestore(
  userId: string,
  theme: ThemePreference,
): Promise<{ theme: ThemePreference }> {
  const normalizedUserId = normalizeString(userId, "");
  if (!normalizedUserId) {
    throw new Error("User is required.");
  }

  const profileRef = doc(firestoreDb, USERS_COLLECTION, normalizedUserId);
  const snapshot = await getDoc(profileRef);
  if (!snapshot.exists()) {
    throw new Error("Learner profile not found.");
  }

  const normalizedTheme = normalizeThemePreference(theme);
  await setDoc(
    profileRef,
    {
      themePreference: normalizedTheme,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return {
    theme: normalizedTheme,
  };
}

function deriveLearnerName(email: string): string {
  const emailPrefix = email.split("@")[0] ?? "";
  if (!emailPrefix) {
    return "Learner";
  }

  const normalized = emailPrefix
    .split(/[._-]+/)
    .filter(Boolean)
    .map((chunk) => `${chunk[0]?.toUpperCase() ?? ""}${chunk.slice(1)}`)
    .join(" ")
    .trim();

  return normalized.length >= NAME_MIN_LENGTH ? normalized : "Learner";
}

function resolveLearnerName(value: unknown, fallbackName: string): string {
  const normalized = normalizeString(value, "");
  if (normalized.length >= NAME_MIN_LENGTH) {
    return normalized;
  }

  return fallbackName;
}

function mapLearnerProfile(options: {
  userId: string;
  profile: FirestoreUserProfile;
  fallbackEmail: string;
  fallbackName: string;
  fallbackCreatedAt: string;
  fallbackUpdatedAt: string;
}): IUser {
  const emailCandidate = normalizeEmail(options.profile.email);
  const resolvedEmail =
    emailCandidate && isValidEmail(emailCandidate)
      ? emailCandidate
      : options.fallbackEmail;

  return {
    _id: options.userId,
    email: resolvedEmail,
    name: resolveLearnerName(options.profile.name, options.fallbackName),
    role: "learner",
    status: normalizeStatus(options.profile.status),
    themePreference: normalizeThemePreference(options.profile.themePreference),
    chineseFontPreference: normalizeChineseFontPreference(
      options.profile.chineseFontPreference,
    ),
    createdAt: normalizeTimestamp(
      options.profile.createdAt,
      options.fallbackCreatedAt,
    ),
    updatedAt: normalizeTimestamp(
      options.profile.updatedAt,
      options.fallbackUpdatedAt,
    ),
  };
}

export async function ensureLearnerProfile(user: User): Promise<IUser> {
  const profileRef = doc(firestoreDb, USERS_COLLECTION, user.uid);
  const existingSnapshot = await getDoc(profileRef);

  const fallbackEmail = ensureValidEmail(user.email);
  const displayName = normalizeString(user.displayName, "");
  const fallbackName =
    displayName.length >= NAME_MIN_LENGTH
      ? displayName
      : deriveLearnerName(fallbackEmail);
  const nowIso = new Date().toISOString();

  if (!existingSnapshot.exists()) {
    await setDoc(
      profileRef,
      {
        email: fallbackEmail,
        name: fallbackName,
        role: "learner",
        status: "active",
        themePreference: DEFAULT_THEME_PREFERENCE,
        chineseFontPreference: DEFAULT_CHINESE_FONT_PREFERENCE,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    return {
      _id: user.uid,
      email: fallbackEmail,
      name: fallbackName,
      role: "learner",
      status: "active",
      themePreference: DEFAULT_THEME_PREFERENCE,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const profile = existingSnapshot.data() as FirestoreUserProfile;

  const existingEmail = normalizeEmail(profile.email);
  const nextEmail =
    existingEmail && isValidEmail(existingEmail)
      ? existingEmail
      : fallbackEmail;

  const existingName = normalizeString(profile.name, "");
  const nextName = resolveLearnerName(profile.name, fallbackName);
  const nextStatus = normalizeStatus(profile.status);
  const nextThemePreference = normalizeThemePreference(profile.themePreference);
  const nextChineseFontPreference = normalizeChineseFontPreference(
    profile.chineseFontPreference,
  );

  const rawTheme = normalizeString(profile.themePreference, "").toLowerCase();

  const shouldBackfillTheme =
    rawTheme !== "light" && rawTheme !== "dark" && rawTheme !== "system";
  const shouldBackfillCreatedAt = !hasValidTimestamp(profile.createdAt);

  const shouldPatch =
    nextName !== existingName ||
    shouldBackfillTheme ||
    shouldBackfillCreatedAt ||
    (profile.chineseFontPreference !== undefined &&
      profile.chineseFontPreference !== nextChineseFontPreference);

  if (shouldPatch) {
    await setDoc(
      profileRef,
      {
        name: nextName,
        themePreference: nextThemePreference,
        chineseFontPreference: nextChineseFontPreference,
        ...(shouldBackfillCreatedAt
          ? {
              createdAt: serverTimestamp(),
            }
          : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }

  const createdAtIso = normalizeTimestamp(profile.createdAt, nowIso);

  return mapLearnerProfile({
    userId: user.uid,
    profile: {
      ...profile,
      email: nextEmail,
      name: nextName,
      role: "learner",
      status: nextStatus,
      themePreference: nextThemePreference,
      chineseFontPreference: nextChineseFontPreference,
      createdAt: shouldBackfillCreatedAt ? nowIso : profile.createdAt,
      updatedAt: shouldPatch ? nowIso : profile.updatedAt,
    },
    fallbackEmail,
    fallbackName,
    fallbackCreatedAt: createdAtIso,
    fallbackUpdatedAt: shouldPatch
      ? nowIso
      : normalizeTimestamp(profile.updatedAt, createdAtIso),
  });
}

export async function resolveLearnerSession(
  user: User,
): Promise<LearnerAuthSession> {
  const profile = await ensureLearnerProfile(user);

  if (profile.status !== "active") {
    await signOut(firebaseAuth).catch(() => {
      // Sign-out best effort keeps inactive accounts from remaining in local auth state.
    });

    throw new Error(LEARNER_ACCOUNT_INACTIVE_ERROR);
  }

  const accessToken = await user.getIdToken();

  return {
    accessToken,
    user: profile,
  };
}

export async function registerLearnerWithFirebase(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<LearnerAuthSession> {
  const name = ensureLearnerName(payload.name);
  const email = ensureValidEmail(payload.email);
  ensurePasswordLength(payload.password, REGISTER_PASSWORD_MIN_LENGTH);

  const credential = await createUserWithEmailAndPassword(
    firebaseAuth,
    email,
    payload.password,
  );

  await updateProfile(credential.user, { displayName: name });

  return resolveLearnerSession(credential.user);
}

export async function loginLearnerWithFirebase(
  email: string,
  password: string,
): Promise<LearnerAuthSession> {
  const normalizedEmail = ensureValidEmail(email);
  ensurePasswordLength(password, LOGIN_PASSWORD_MIN_LENGTH);

  const credential = await signInWithEmailAndPassword(
    firebaseAuth,
    normalizedEmail,
    password,
  );

  return resolveLearnerSession(credential.user);
}

async function signInLearnerWithGoogle(): Promise<LearnerAuthSession> {
  const credential = await signInWithPopup(
    firebaseAuth,
    createGoogleProvider(),
  );
  return resolveLearnerSession(credential.user);
}

export async function loginLearnerWithGoogleFirebase(): Promise<LearnerAuthSession> {
  return signInLearnerWithGoogle();
}

export async function registerLearnerWithGoogleFirebase(): Promise<LearnerAuthSession> {
  return signInLearnerWithGoogle();
}

export async function logoutLearnerWithFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

export async function requestPasswordResetWithFirebase(
  email: string,
): Promise<void> {
  const normalizedEmail = ensureValidEmail(email);

  const resetContinueUrl = buildResetContinueUrl();

  if (!resetContinueUrl) {
    await sendPasswordResetEmail(firebaseAuth, normalizedEmail);
    return;
  }

  const actionCodeSettings: ActionCodeSettings = {
    url: resetContinueUrl,
    handleCodeInApp: true,
  };

  try {
    await sendPasswordResetEmail(
      firebaseAuth,
      normalizedEmail,
      actionCodeSettings,
    );
  } catch (error) {
    const code = getFirebaseErrorCode(error);
    if (
      code === "auth/invalid-continue-uri" ||
      code === "auth/missing-continue-uri" ||
      code === "auth/unauthorized-continue-uri"
    ) {
      // Fallback keeps reset working even when the domain is not yet allow-listed.
      await sendPasswordResetEmail(firebaseAuth, normalizedEmail);
      return;
    }

    throw error;
  }
}

export async function verifyPasswordResetCodeWithFirebase(
  oobCode: string,
): Promise<string> {
  const resetCode = normalizeString(oobCode, "");
  if (!resetCode) {
    throw new Error("Reset code is required.");
  }

  return verifyPasswordResetCode(firebaseAuth, resetCode);
}

export async function resetPasswordWithFirebase(payload: {
  oobCode: string;
  newPassword: string;
}): Promise<void> {
  const resetCode = normalizeString(payload.oobCode, "");
  if (!resetCode) {
    throw new Error("Reset code is required.");
  }

  ensurePasswordLength(payload.newPassword, RESET_PASSWORD_MIN_LENGTH);

  await confirmPasswordReset(firebaseAuth, resetCode, payload.newPassword);
}
