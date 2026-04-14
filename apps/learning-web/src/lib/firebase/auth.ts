import {
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  setPersistence,
} from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase/client";

let authPersistenceConfigured = false;

async function trySetAuthPersistence(
  persistence: Parameters<typeof setPersistence>[1],
) {
  try {
    await setPersistence(firebaseAuth, persistence);
    return true;
  } catch {
    return false;
  }
}

export async function setupFirebaseAuth(): Promise<void> {
  if (authPersistenceConfigured) {
    return;
  }

  authPersistenceConfigured = true;

  // Prefer durable local persistence, then degrade gracefully by capability.
  if (await trySetAuthPersistence(browserLocalPersistence)) {
    return;
  }

  if (await trySetAuthPersistence(browserSessionPersistence)) {
    return;
  }

  await setPersistence(firebaseAuth, inMemoryPersistence);
}
