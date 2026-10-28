import type { LearnerActivityContext } from "@repo/types";
import { firebaseAuth } from "@/lib/firebase/client";

declare global {
  interface Window {
    __HSK_API_URL__?: string;
  }
}

function normalizeApiBaseUrl(value: string): string {
  const normalized = value.trim().replace(/\/+$/, "");
  if (!normalized) return "";
  return /\/api\/v\d+$/i.test(normalized) ? normalized : `${normalized}/api/v1`;
}

function resolveActivityApiBaseUrl(): string | null {
  const runtimeUrl =
    typeof window !== "undefined" ? window.__HSK_API_URL__ : undefined;
  const env = import.meta.env as ImportMetaEnv & {
    APP_API_URL?: string;
    VITE_API_URL?: string;
  };
  const configuredUrl = runtimeUrl || env.APP_API_URL || env.VITE_API_URL;

  if (configuredUrl?.trim()) {
    return normalizeApiBaseUrl(configuredUrl);
  }

  if (env.DEV) {
    return "http://localhost:5000/api/v1";
  }

  return null;
}

async function sendActivityRequest(
  path: string,
  token: string,
  ownerId: string,
  payload: {
    sessionId: string;
    context: LearnerActivityContext;
    resume?: boolean;
  },
): Promise<boolean> {
  const baseUrl = resolveActivityApiBaseUrl();
  if (!baseUrl) return false;
  const retryAfter = activityAuthRetryAfter.get(ownerId) ?? 0;
  if (retryAfter > Date.now()) return false;
  activityAuthRetryAfter.delete(ownerId);
  if (!token) {
    await enqueueActivityRequest(path, ownerId, payload);
    return false;
  }

  try {
    const response = await postActivityWithTokenRefresh(
      `${baseUrl}${path}`,
      token,
      ownerId,
      payload,
      path.endsWith("/end"),
    );
    if (response.ok) {
      activityAuthRetryAfter.delete(ownerId);
      return true;
    }

    // Authentication failures cannot be repaired by replaying an old queued
    // activity event. Avoid retrying it every time the device comes online.
    if (response.status === 401) {
      activityAuthRetryAfter.set(ownerId, Date.now() + AUTH_RETRY_COOLDOWN_MS);
      return false;
    }
  } catch {
    // Keep the event locally and retry when connectivity returns.
  }

  await enqueueActivityRequest(path, ownerId, payload);
  return false;
}

async function postActivityWithTokenRefresh(
  url: string,
  token: string,
  ownerId: string,
  payload: QueuedActivityRequest["payload"],
  keepalive = false,
): Promise<Response> {
  const post = (accessToken: string) =>
    fetch(url, {
      method: "POST",
      keepalive,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

  const response = await post(token);
  if (response.status !== 401) return response;

  const user = firebaseAuth.currentUser;
  if (!user || user.uid !== ownerId) return response;

  const refreshedToken = await user.getIdToken(true).catch(() => null);
  if (!refreshedToken || refreshedToken === token) return response;
  return post(refreshedToken);
}

type QueuedActivityRequest = {
  id: string;
  createdAt: number;
  ownerId: string;
  path: string;
  payload: {
    sessionId: string;
    context: LearnerActivityContext;
    resume?: boolean;
  };
};

const ACTIVITY_DB_NAME = "hsk-learning-offline";
const ACTIVITY_STORE_NAME = "activity-outbox";
const AUTH_RETRY_COOLDOWN_MS = 60_000;
const activityAuthRetryAfter = new Map<string, number>();
let activityDbPromise: Promise<IDBDatabase | null> | null = null;

function openActivityDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (activityDbPromise) return activityDbPromise;
  activityDbPromise = new Promise((resolve) => {
    const request = indexedDB.open(ACTIVITY_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ACTIVITY_STORE_NAME)) {
        db.createObjectStore(ACTIVITY_STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return activityDbPromise;
}

async function enqueueActivityRequest(
  path: string,
  ownerId: string,
  payload: QueuedActivityRequest["payload"],
): Promise<void> {
  const db = await openActivityDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const transaction = db.transaction(ACTIVITY_STORE_NAME, "readwrite");
    const store = transaction.objectStore(ACTIVITY_STORE_NAME);
    const id = `${path.includes("/heartbeat") ? "heartbeat" : path.endsWith("/end") ? "end" : "start"}:${payload.sessionId}`;
    const existingRequest = store.get(id);
    existingRequest.onsuccess = () => {
      const existing = existingRequest.result as
        | QueuedActivityRequest
        | undefined;
      store.put({
        id,
        createdAt: existing?.createdAt ?? Date.now(),
        ownerId,
        path,
        payload,
      } satisfies QueuedActivityRequest);
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
  });
}

export async function syncQueuedLearnerActivity(
  token: string,
  ownerId: string,
): Promise<void> {
  const baseUrl = resolveActivityApiBaseUrl();
  const db = await openActivityDb();
  if (!baseUrl || !token || !db) return;
  if ((activityAuthRetryAfter.get(ownerId) ?? 0) > Date.now()) return;
  const records = await new Promise<QueuedActivityRequest[]>((resolve) => {
    const request = db
      .transaction(ACTIVITY_STORE_NAME, "readonly")
      .objectStore(ACTIVITY_STORE_NAME)
      .getAll();
    request.onsuccess = () =>
      resolve(request.result as QueuedActivityRequest[]);
    request.onerror = () => resolve([]);
  });
  const ownedRecords = records
    .filter((record) => record.ownerId === ownerId)
    .sort((left, right) => left.createdAt - right.createdAt);
  for (const record of ownedRecords) {
    try {
      const response = await postActivityWithTokenRefresh(
        `${baseUrl}${record.path}`,
        token,
        ownerId,
        record.payload,
      );
      if (response.status === 401) {
        activityAuthRetryAfter.set(ownerId, Date.now() + AUTH_RETRY_COOLDOWN_MS);
        const currentUser = firebaseAuth.currentUser;
        if (currentUser?.uid === ownerId) {
          await new Promise<void>((resolve) => {
            const transaction = db.transaction(ACTIVITY_STORE_NAME, "readwrite");
            const store = transaction.objectStore(ACTIVITY_STORE_NAME);
            for (const ownedRecord of ownedRecords) {
              store.delete(ownedRecord.id);
            }
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => resolve();
          });
        }
        break;
      }
      if (!response.ok) break;
      await new Promise<void>((resolve) => {
        const transaction = db.transaction(ACTIVITY_STORE_NAME, "readwrite");
        transaction.objectStore(ACTIVITY_STORE_NAME).delete(record.id);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => resolve();
      });
    } catch {
      break;
    }
  }
}

export function startLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  token: string,
  ownerId: string,
): Promise<boolean> {
  return sendActivityRequest("/activity/sessions", token, ownerId, {
    sessionId,
    context,
  });
}

export function heartbeatLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  token: string,
  ownerId: string,
  resume = false,
): Promise<boolean> {
  return sendActivityRequest(
    `/activity/sessions/${sessionId}/heartbeat`,
    token,
    ownerId,
    {
      sessionId,
      context,
      resume,
    },
  );
}

export function endLearnerActivity(
  sessionId: string,
  context: LearnerActivityContext,
  token: string,
  ownerId: string,
): Promise<boolean> {
  return sendActivityRequest(
    `/activity/sessions/${sessionId}/end`,
    token,
    ownerId,
    {
      sessionId,
      context,
    },
  );
}
