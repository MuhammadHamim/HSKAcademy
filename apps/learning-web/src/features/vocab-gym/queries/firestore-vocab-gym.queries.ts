import type { IVocabGymCloudState } from "@repo/types";
import {
  fetchVocabGymCloudState,
  saveVocabGymCloudStatePatch,
} from "@/features/vocab-gym/services/firestore-vocab-gym-progress.service";
import { SESSION_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

type CachedState = {
  data: IVocabGymCloudState | null;
  updatedAt: number;
};

const vocabGymStateCache = new Map<string, CachedState>();
const vocabGymStateInflight = new Map<
  string,
  Promise<IVocabGymCloudState | null>
>();

function normalizeUserId(value: string): string {
  return value.trim();
}

function isFresh(updatedAt: number, staleTimeMs: number): boolean {
  return Date.now() - updatedAt <= staleTimeMs;
}

export async function preloadVocabGymCloudState(options: {
  userId: string;
  staleTimeMs?: number;
  force?: boolean;
}): Promise<IVocabGymCloudState | null> {
  const userId = normalizeUserId(options.userId);
  if (!userId) {
    return null;
  }

  const staleTimeMs = options.staleTimeMs ?? SESSION_QUERY_STALE_TIME_MS;
  const cached = vocabGymStateCache.get(userId);

  if (!options.force && cached && isFresh(cached.updatedAt, staleTimeMs)) {
    return cached.data;
  }

  const inflight = vocabGymStateInflight.get(userId);
  if (inflight) {
    return inflight;
  }

  const request = fetchVocabGymCloudState(userId)
    .then((state) => {
      vocabGymStateCache.set(userId, {
        data: state,
        updatedAt: Date.now(),
      });

      return state;
    })
    .finally(() => {
      vocabGymStateInflight.delete(userId);
    });

  vocabGymStateInflight.set(userId, request);
  return request;
}

export async function patchVocabGymCloudState(options: {
  userId: string;
  patch: Partial<IVocabGymCloudState>;
}): Promise<IVocabGymCloudState> {
  const userId = normalizeUserId(options.userId);
  if (!userId) {
    throw new Error("User is required.");
  }

  const nextState = await saveVocabGymCloudStatePatch({
    userId,
    patch: options.patch,
  });

  vocabGymStateCache.set(userId, {
    data: nextState,
    updatedAt: Date.now(),
  });

  return nextState;
}

export function clearVocabGymCloudStateCache(userId?: string): void {
  if (!userId) {
    vocabGymStateCache.clear();
    return;
  }

  vocabGymStateCache.delete(normalizeUserId(userId));
}
