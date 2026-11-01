const MAX_ATTEMPTS = 3;
const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const RETRYABLE_NETWORK_CODES = new Set([
  "ECONNABORTED",
  "ETIMEDOUT",
  "ERR_NETWORK",
]);

type RetryableError = {
  code?: unknown;
  message?: unknown;
  response?: { status?: unknown };
};

export function isRetryableStoryAudioError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as RetryableError;
  const status = Number(candidate.response?.status);
  if (RETRYABLE_HTTP_STATUSES.has(status)) return true;

  const code = typeof candidate.code === "string" ? candidate.code : "";
  const message = typeof candidate.message === "string" ? candidate.message : "";
  return (
    RETRYABLE_NETWORK_CODES.has(code) ||
    /network error|timed? ?out/i.test(message)
  );
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

export async function retryStoryAudioRequest<T>(
  request: () => Promise<T>,
  onRetry?: (attempt: number) => void,
): Promise<T> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      return await request();
    } catch (error) {
      if (attempt === MAX_ATTEMPTS || !isRetryableStoryAudioError(error)) {
        throw error;
      }
      onRetry?.(attempt + 1);
      await wait(attempt * 1_000);
    }
  }

  throw new Error("Audio synthesis ran out of retry attempts.");
}
