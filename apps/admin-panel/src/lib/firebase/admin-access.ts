import { doc, getDoc } from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function ensureFirebaseAdminAccess(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error(
      "Firebase admin session is missing. Sign in again with Firebase-enabled admin access.",
    );
  }

  const token = await user.getIdTokenResult(true);
  const role = normalizeString(token.claims.role).toLowerCase();
  const isAdmin = role === "admin" || token.claims.admin === true;

  if (isAdmin) {
    return;
  }

  const adminProfileSnapshot = await getDoc(
    doc(firestoreDb, "admins", user.uid),
  );
  if (adminProfileSnapshot.exists()) {
    return;
  }

  throw new Error(
    "Firebase account is missing admin authorization. Assign role=admin (or admin=true) custom claim, or ensure admins/{uid} profile exists.",
  );
}
