import {
  type ActionCodeSettings,
  confirmPasswordReset,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
} from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase/client";
import { setupFirebaseAuth } from "@/lib/firebase/auth";

const RESET_PASSWORD_PATH = "/login/reset-password";

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function buildResetContinueUrl(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const origin = window.location.origin;
  if (!origin) {
    return null;
  }

  return `${origin}${RESET_PASSWORD_PATH}`;
}

export async function requestAdminPasswordResetWithFirebase(
  email: string,
): Promise<void> {
  await setupFirebaseAuth();

  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    throw new Error("Admin email is required.");
  }

  const continueUrl = buildResetContinueUrl();
  if (!continueUrl) {
    await sendPasswordResetEmail(firebaseAuth, normalizedEmail);
    return;
  }

  const actionCodeSettings: ActionCodeSettings = {
    url: continueUrl,
    handleCodeInApp: true,
  };

  try {
    await sendPasswordResetEmail(
      firebaseAuth,
      normalizedEmail,
      actionCodeSettings,
    );
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";

    if (
      code === "auth/invalid-continue-uri" ||
      code === "auth/missing-continue-uri" ||
      code === "auth/unauthorized-continue-uri"
    ) {
      await sendPasswordResetEmail(firebaseAuth, normalizedEmail);
      return;
    }

    throw error;
  }
}

export async function verifyAdminPasswordResetCodeWithFirebase(
  oobCode: string,
): Promise<string> {
  await setupFirebaseAuth();

  const resetCode = oobCode.trim();
  if (!resetCode) {
    throw new Error("Reset code is required.");
  }

  return verifyPasswordResetCode(firebaseAuth, resetCode);
}

export async function resetAdminPasswordWithFirebase(payload: {
  oobCode: string;
  newPassword: string;
}): Promise<void> {
  await setupFirebaseAuth();

  const resetCode = payload.oobCode.trim();
  if (!resetCode) {
    throw new Error("Reset code is required.");
  }

  const nextPassword = payload.newPassword.trim();
  if (nextPassword.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  await confirmPasswordReset(firebaseAuth, resetCode, nextPassword);
}
