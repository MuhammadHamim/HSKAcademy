const CHUNK_RECOVERY_FLAG_KEY = "hsk-admin:chunk-recovery-attempted";

const DYNAMIC_IMPORT_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /failed to load module script/i,
  /module script but the server responded with a mime type of "text\/html"/i,
];

function normalizeErrorMessage(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (value instanceof Error) {
    return value.message;
  }

  if (value && typeof value === "object") {
    const maybeMessage = (value as { message?: unknown }).message;
    if (typeof maybeMessage === "string") {
      return maybeMessage;
    }
  }

  return "";
}

function shouldRecoverFromError(message: string): boolean {
  if (!message) {
    return false;
  }

  return DYNAMIC_IMPORT_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

function attemptSingleRecoveryReload(reason: string): void {
  const attemptedAlready =
    window.sessionStorage.getItem(CHUNK_RECOVERY_FLAG_KEY) === "1";

  if (attemptedAlready) {
    console.error(
      `[chunk-recovery] Dynamic import recovery already attempted. Last reason: ${reason}`,
    );
    return;
  }

  window.sessionStorage.setItem(CHUNK_RECOVERY_FLAG_KEY, "1");
  console.warn(
    `[chunk-recovery] Reloading page after chunk load failure: ${reason}`,
  );
  window.location.reload();
}

export function registerChunkErrorRecovery(): void {
  if (typeof window === "undefined") {
    return;
  }

  // App boot succeeded, so future chunk failures may trigger one recovery again.
  window.sessionStorage.removeItem(CHUNK_RECOVERY_FLAG_KEY);

  window.addEventListener(
    "vite:preloadError",
    (event: Event) => {
      const customEvent = event as CustomEvent<{ payload?: unknown }>;
      const message = normalizeErrorMessage(customEvent.detail?.payload);
      event.preventDefault();
      attemptSingleRecoveryReload(message || "vite:preloadError");
    },
    { passive: false },
  );

  window.addEventListener("unhandledrejection", (event) => {
    const message = normalizeErrorMessage(event.reason);
    if (!shouldRecoverFromError(message)) {
      return;
    }

    event.preventDefault();
    attemptSingleRecoveryReload(message);
  });

  window.addEventListener("error", (event) => {
    const errorEvent = event as ErrorEvent;
    const message = normalizeErrorMessage(errorEvent.message);
    if (!shouldRecoverFromError(message)) {
      return;
    }

    attemptSingleRecoveryReload(message);
  });
}
