import { useEffect, useMemo, useRef, useState } from "react";
import type {
  IDictionarySearchParams,
  IDictionarySearchResponse,
} from "@repo/types";
import {
  fetchDictionarySearch,
  getDictionarySearchPlaceholder,
  hasSufficientDictionarySearchInput,
} from "@/features/dictionary/services/firestore-dictionary.service";

const DICTIONARY_PRELOAD_DEFAULT_QUERY = "你";
const DICTIONARY_PRELOAD_DEFAULT_LIMIT = 1;
const DICTIONARY_PRELOAD_STALE_TIME_MS = 5 * 60 * 1000;
const DICTIONARY_QUERY_MEMORY_CACHE_TTL_MS = 30 * 60 * 1000;

const dictionaryPreloadInFlight = new Map<string, Promise<void>>();
const dictionarySearchMemoryCache = new Map<
  string,
  {
    data: IDictionarySearchResponse;
    updatedAt: number;
  }
>();

export type DictionarySearchPreloadParams = {
  query?: string;
  limit?: number;
  hskLevel?: number;
};

type DictionarySearchQueryState = {
  data: IDictionarySearchResponse | undefined;
  error: unknown;
  isError: boolean;
  isFetching: boolean;
  dataUpdatedAt: number;
};

function normalizeDictionarySearchParams(
  params: IDictionarySearchParams,
): IDictionarySearchParams {
  return {
    query: params.query.trim(),
    limit: params.limit ?? 12,
    hskLevel: params.hskLevel,
  };
}

function buildDictionarySearchCacheKey(
  params: IDictionarySearchParams,
): string {
  return JSON.stringify([
    "firestore-dictionary-search",
    params.query.trim().toLowerCase(),
    params.limit ?? 12,
    params.hskLevel ?? "all",
  ]);
}

function readDictionarySearchMemoryCache(key: string): {
  data: IDictionarySearchResponse;
  updatedAt: number;
} | null {
  const cached = dictionarySearchMemoryCache.get(key);
  if (!cached) {
    return null;
  }

  if (Date.now() - cached.updatedAt > DICTIONARY_QUERY_MEMORY_CACHE_TTL_MS) {
    dictionarySearchMemoryCache.delete(key);
    return null;
  }

  return cached;
}

function writeDictionarySearchMemoryCache(
  key: string,
  data: IDictionarySearchResponse,
): number {
  const updatedAt = Date.now();
  dictionarySearchMemoryCache.set(key, {
    data,
    updatedAt,
  });

  return updatedAt;
}

function normalizeDictionarySearchPreloadParams(
  params?: DictionarySearchPreloadParams,
): Required<Pick<IDictionarySearchParams, "query">> & {
  limit: number;
  hskLevel?: number;
} {
  const query = (params?.query ?? DICTIONARY_PRELOAD_DEFAULT_QUERY).trim();

  return {
    query: query || DICTIONARY_PRELOAD_DEFAULT_QUERY,
    limit: params?.limit ?? DICTIONARY_PRELOAD_DEFAULT_LIMIT,
    hskLevel: params?.hskLevel,
  };
}

export async function preloadDictionarySearch(
  params?: DictionarySearchPreloadParams,
): Promise<void> {
  const normalized = normalizeDictionarySearchPreloadParams(params);

  const cacheKey = buildDictionarySearchCacheKey({
    query: normalized.query,
    limit: normalized.limit,
    hskLevel: normalized.hskLevel,
  });

  const cached = readDictionarySearchMemoryCache(cacheKey);
  if (
    cached &&
    Date.now() - cached.updatedAt < DICTIONARY_PRELOAD_STALE_TIME_MS
  ) {
    return;
  }

  const existing = dictionaryPreloadInFlight.get(cacheKey);
  if (existing) {
    await existing;
    return;
  }

  const preloadPromise = fetchDictionarySearch({
    query: normalized.query,
    limit: normalized.limit,
    hskLevel: normalized.hskLevel,
  })
    .then((payload) => {
      writeDictionarySearchMemoryCache(cacheKey, payload);
    })
    .catch(() => {
      // Ignore preload failures; interactive search falls back to on-demand fetching.
    })
    .finally(() => {
      dictionaryPreloadInFlight.delete(cacheKey);
    });

  dictionaryPreloadInFlight.set(cacheKey, preloadPromise);
  await preloadPromise;
}

function createDictionarySearchState(input: {
  data?: IDictionarySearchResponse;
  error?: unknown;
  isFetching: boolean;
  dataUpdatedAt?: number;
}): DictionarySearchQueryState {
  return {
    data: input.data,
    error: input.error ?? null,
    isError: input.error != null,
    isFetching: input.isFetching,
    dataUpdatedAt: input.dataUpdatedAt ?? 0,
  };
}

export function useDictionarySearchQuery(params: IDictionarySearchParams) {
  const normalized = useMemo(
    () => normalizeDictionarySearchParams(params),
    [params.query, params.limit, params.hskLevel],
  );
  const canSearch = hasSufficientDictionarySearchInput(normalized.query);
  const placeholderPayload = useMemo(
    () => (canSearch ? getDictionarySearchPlaceholder(normalized) : null),
    [canSearch, normalized],
  );
  const cacheKey = useMemo(
    () => buildDictionarySearchCacheKey(normalized),
    [normalized],
  );

  const [state, setState] = useState<DictionarySearchQueryState>(() => {
    const cached = canSearch ? readDictionarySearchMemoryCache(cacheKey) : null;
    return createDictionarySearchState({
      data: cached?.data ?? placeholderPayload ?? undefined,
      isFetching: canSearch && !cached && !placeholderPayload,
      dataUpdatedAt: cached?.updatedAt,
    });
  });

  const requestSequenceRef = useRef(0);

  useEffect(() => {
    if (!canSearch) {
      setState((previous) =>
        createDictionarySearchState({
          data: previous.data ?? placeholderPayload ?? undefined,
          isFetching: false,
          dataUpdatedAt: previous.dataUpdatedAt,
        }),
      );
      return;
    }

    const cached = readDictionarySearchMemoryCache(cacheKey);
    if (cached) {
      setState(
        createDictionarySearchState({
          data: cached.data,
          isFetching: false,
          dataUpdatedAt: cached.updatedAt,
        }),
      );
      return;
    }

    const nextRequestSequence = requestSequenceRef.current + 1;
    requestSequenceRef.current = nextRequestSequence;

    const controller = new AbortController();

    setState((previous) =>
      createDictionarySearchState({
        data: previous.data ?? placeholderPayload ?? undefined,
        isFetching: true,
        dataUpdatedAt: previous.dataUpdatedAt,
      }),
    );

    void fetchDictionarySearch(normalized, controller.signal)
      .then((payload) => {
        if (requestSequenceRef.current !== nextRequestSequence) {
          return;
        }

        const updatedAt = writeDictionarySearchMemoryCache(cacheKey, payload);

        setState(
          createDictionarySearchState({
            data: payload,
            isFetching: false,
            dataUpdatedAt: updatedAt,
          }),
        );
      })
      .catch((error) => {
        if (requestSequenceRef.current !== nextRequestSequence) {
          return;
        }

        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setState((previous) =>
          createDictionarySearchState({
            data: previous.data,
            error,
            isFetching: false,
            dataUpdatedAt: previous.dataUpdatedAt,
          }),
        );
      });

    return () => {
      controller.abort();
    };
  }, [cacheKey, canSearch, normalized, placeholderPayload]);

  return state;
}
