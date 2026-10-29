import { redirect } from "react-router";
import { firebaseAuth } from "@/lib/firebase/client";

/** Redirects to sign-in before a protected route starts loading Firestore data. */
export async function requireLearnerAuth(request: Request): Promise<void> {
  await firebaseAuth.authStateReady();
  if (firebaseAuth.currentUser) return;

  const url = new URL(request.url);
  const from = `${url.pathname}${url.search}${url.hash}`;
  throw redirect(`/login?from=${encodeURIComponent(from)}`);
}
