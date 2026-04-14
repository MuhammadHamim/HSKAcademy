import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseOptions,
} from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  enableIndexedDbPersistence,
  enableMultiTabIndexedDbPersistence,
  getFirestore,
} from "firebase/firestore";

const FIREBASE_REGION = "asia-east2";

function readFirebaseEnv(name: string, legacyName: string): string | undefined {
  const value = import.meta.env[name];
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  const legacyValue = import.meta.env[legacyName];
  if (typeof legacyValue === "string" && legacyValue.trim()) {
    return legacyValue.trim();
  }

  return undefined;
}

const firebaseConfig: FirebaseOptions = {
  apiKey: readFirebaseEnv("APP_FIREBASE_API_KEY", "VITE_FIREBASE_API_KEY"),
  authDomain: readFirebaseEnv(
    "APP_FIREBASE_AUTH_DOMAIN",
    "VITE_FIREBASE_AUTH_DOMAIN",
  ),
  projectId: readFirebaseEnv(
    "APP_FIREBASE_PROJECT_ID",
    "VITE_FIREBASE_PROJECT_ID",
  ),
  storageBucket: readFirebaseEnv(
    "APP_FIREBASE_STORAGE_BUCKET",
    "VITE_FIREBASE_STORAGE_BUCKET",
  ),
  messagingSenderId: readFirebaseEnv(
    "APP_FIREBASE_MESSAGING_SENDER_ID",
    "VITE_FIREBASE_MESSAGING_SENDER_ID",
  ),
  appId: readFirebaseEnv("APP_FIREBASE_APP_ID", "VITE_FIREBASE_APP_ID"),
};

const missingConfigKeys = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (typeof window !== "undefined" && missingConfigKeys.length > 0) {
  console.warn(
    `Firebase config is missing: ${missingConfigKeys.join(", ")}. Admin-panel Firebase model adapters will fail until these env vars are provided.`,
  );
}

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const firebaseAuth = getAuth(firebaseApp);
export const firestoreDb = getFirestore(firebaseApp);

let firebaseInitializationPromise: Promise<void> | null = null;

function readEnvString(
  name: string,
  fallback: string,
  legacyName?: string,
): string {
  const value = import.meta.env[name];
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (legacyName) {
    const legacyValue = import.meta.env[legacyName];
    if (typeof legacyValue === "string" && legacyValue.trim()) {
      return legacyValue.trim();
    }
  }

  return fallback;
}

function readEnvNumber(
  name: string,
  fallback: number,
  legacyName?: string,
): number {
  const value = import.meta.env[name];
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  if (legacyName) {
    const legacyValue = import.meta.env[legacyName];
    if (typeof legacyValue === "number" && Number.isFinite(legacyValue)) {
      return Math.trunc(legacyValue);
    }

    if (typeof legacyValue === "string") {
      const parsedLegacy = Number.parseInt(legacyValue, 10);
      if (Number.isFinite(parsedLegacy)) {
        return parsedLegacy;
      }
    }
  }

  return fallback;
}

function isFirestoreErrorCode(error: unknown, code: string): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const errorCode = (error as { code?: unknown }).code;
  return typeof errorCode === "string" && errorCode === code;
}

function connectFirestoreEmulatorIfEnabled(): void {
  if (typeof window === "undefined") {
    return;
  }

  const shouldUseEmulator =
    import.meta.env.DEV &&
    String(
      readFirebaseEnv(
        "APP_FIREBASE_USE_FIRESTORE_EMULATOR",
        "VITE_FIREBASE_USE_FIRESTORE_EMULATOR",
      ) ?? "false",
    ) === "true";

  if (!shouldUseEmulator) {
    return;
  }

  const scope = globalThis as typeof globalThis & {
    __hskAdminFirestoreEmulatorConnected?: boolean;
  };

  if (scope.__hskAdminFirestoreEmulatorConnected) {
    return;
  }

  const host = readEnvString(
    "APP_FIRESTORE_EMULATOR_HOST",
    "127.0.0.1",
    "VITE_FIRESTORE_EMULATOR_HOST",
  );
  const port = readEnvNumber(
    "APP_FIRESTORE_EMULATOR_PORT",
    8080,
    "VITE_FIRESTORE_EMULATOR_PORT",
  );

  connectFirestoreEmulator(firestoreDb, host, port);
  scope.__hskAdminFirestoreEmulatorConnected = true;
}

async function enableFirestoreOfflinePersistence(): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  try {
    await enableIndexedDbPersistence(firestoreDb);
    return;
  } catch (error) {
    if (isFirestoreErrorCode(error, "failed-precondition")) {
      try {
        await enableMultiTabIndexedDbPersistence(firestoreDb);
        return;
      } catch {
        // Another tab already controls persistence. Continue with memory cache.
        return;
      }
    }

    if (isFirestoreErrorCode(error, "unimplemented")) {
      console.warn(
        "IndexedDB persistence is not supported in this browser environment.",
      );
      return;
    }

    console.warn("Unable to enable Firestore persistence.", error);
  }
}

export async function initializeFirebaseServices(): Promise<void> {
  if (firebaseInitializationPromise) {
    return firebaseInitializationPromise;
  }

  firebaseInitializationPromise = (async () => {
    connectFirestoreEmulatorIfEnabled();
    await enableFirestoreOfflinePersistence();
  })();

  return firebaseInitializationPromise;
}

void initializeFirebaseServices().catch(() => {
  // Firestore works without persistence; this keeps startup resilient.
});

export { FIREBASE_REGION };
