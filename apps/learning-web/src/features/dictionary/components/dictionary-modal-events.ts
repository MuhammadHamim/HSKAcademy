export const DICTIONARY_MODAL_OPEN_EVENT = "hsk:dictionary:open";

const MAX_DICTIONARY_QUERY_LENGTH = 80;

export type DictionaryModalOpenRequest = {
  query?: string;
};

function normalizeDictionaryModalQuery(
  query: string | undefined,
): string | undefined {
  if (typeof query !== "string") {
    return undefined;
  }

  const normalized = query.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) {
    return undefined;
  }

  return normalized.slice(0, MAX_DICTIONARY_QUERY_LENGTH);
}

declare global {
  interface Window {
    __HSK_DICTIONARY_PENDING_OPEN__?: DictionaryModalOpenRequest;
  }
}

export function requestDictionaryModalOpen(
  request?: DictionaryModalOpenRequest,
): void {
  if (typeof window === "undefined") {
    return;
  }

  const normalizedQuery = normalizeDictionaryModalQuery(request?.query);
  const nextRequest: DictionaryModalOpenRequest =
    normalizedQuery == null ? {} : { query: normalizedQuery };

  window.__HSK_DICTIONARY_PENDING_OPEN__ = nextRequest;
  window.dispatchEvent(
    new CustomEvent<DictionaryModalOpenRequest>(DICTIONARY_MODAL_OPEN_EVENT, {
      detail: nextRequest,
    }),
  );
}

export function consumeDictionaryModalOpenRequest(): DictionaryModalOpenRequest | null {
  if (typeof window === "undefined") {
    return null;
  }

  const request = window.__HSK_DICTIONARY_PENDING_OPEN__;
  if (!request) {
    return null;
  }

  window.__HSK_DICTIONARY_PENDING_OPEN__ = undefined;
  return request;
}
