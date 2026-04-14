import { onIdTokenChanged } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase/client";
import {
  LEARNER_ACCOUNT_INACTIVE_ERROR,
  resolveLearnerSession,
} from "@/features/auth/services/firebase-auth.service";
import {
  isFirebaseAccessToken,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

let initialized = false;

export function initializeFirebaseAuthSessionSync(): void {
  if (initialized) {
    return;
  }

  initialized = true;

  onIdTokenChanged(firebaseAuth, async (user) => {
    const authStore = useLearnerAuthStore.getState();

    if (!user) {
      if (isFirebaseAccessToken(authStore.accessToken)) {
        authStore.clearSession();
      }
      return;
    }

    try {
      const session = await resolveLearnerSession(user);
      useLearnerAuthStore
        .getState()
        .setSession(session.accessToken, session.user);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === LEARNER_ACCOUNT_INACTIVE_ERROR
      ) {
        useLearnerAuthStore.getState().clearSession();
      }

      // Keep current session untouched if profile hydration fails transiently.
    }
  });
}
