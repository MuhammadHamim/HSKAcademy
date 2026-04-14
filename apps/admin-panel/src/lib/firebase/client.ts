import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseOptions,
} from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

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
