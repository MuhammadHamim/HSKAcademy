export const DICTIONARY_MODAL_OPEN_EVENT = "hsk:dictionary:open";

declare global {
  interface Window {
    __HSK_DICTIONARY_PENDING_OPEN__?: boolean;
  }
}

export function requestDictionaryModalOpen(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.__HSK_DICTIONARY_PENDING_OPEN__ = true;
  window.dispatchEvent(new Event(DICTIONARY_MODAL_OPEN_EVENT));
}

export function consumeDictionaryModalOpenRequest(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const hasPendingRequest = window.__HSK_DICTIONARY_PENDING_OPEN__ === true;
  if (hasPendingRequest) {
    window.__HSK_DICTIONARY_PENDING_OPEN__ = false;
  }

  return hasPendingRequest;
}
