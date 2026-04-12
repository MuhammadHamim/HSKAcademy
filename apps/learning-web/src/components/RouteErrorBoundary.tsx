import { useEffect, useMemo, useState } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router";

type HeaderBag = {
  get?: (name: string) => unknown;
} & Record<string, unknown>;

type RateLimitInfo = {
  retryAfterSeconds?: number;
  backendMessage?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return undefined;
}

function readHeaderValue(
  headers: unknown,
  headerName: string,
): string | undefined {
  if (!isRecord(headers)) {
    return undefined;
  }

  const headerContainer = headers as HeaderBag;

  if (typeof headerContainer.get === "function") {
    const valueFromGetter = headerContainer.get(headerName);
    if (typeof valueFromGetter === "string" && valueFromGetter.trim()) {
      return valueFromGetter.trim();
    }
  }

  const directValue =
    headerContainer[headerName] ??
    headerContainer[headerName.toLowerCase()] ??
    headerContainer[headerName.toUpperCase()];

  if (typeof directValue === "string" && directValue.trim()) {
    return directValue.trim();
  }

  if (Array.isArray(directValue)) {
    const firstValue = directValue.find(
      (value) => typeof value === "string" && value.trim().length > 0,
    );
    if (typeof firstValue === "string") {
      return firstValue.trim();
    }
  }

  return undefined;
}

function parseRetryAfterSeconds(rawValue: string): number | undefined {
  const asNumber = Number(rawValue);
  if (Number.isFinite(asNumber) && asNumber >= 0) {
    return Math.ceil(asNumber);
  }

  const asDateMs = Date.parse(rawValue);
  if (Number.isNaN(asDateMs)) {
    return undefined;
  }

  return Math.max(0, Math.ceil((asDateMs - Date.now()) / 1000));
}

function parseRateLimitResetFromCombinedHeader(
  rawValue: string,
): number | undefined {
  const resetMatch = /(?:^|[,;]\s*)reset=(\d+)/i.exec(rawValue);
  if (!resetMatch) {
    return undefined;
  }

  const parsed = Number(resetMatch[1]);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  return Math.max(0, Math.ceil(parsed));
}

function extractRetryAfterSeconds(headers: unknown): number | undefined {
  const retryAfter = readHeaderValue(headers, "retry-after");
  if (retryAfter) {
    const parsed = parseRetryAfterSeconds(retryAfter);
    if (parsed !== undefined) {
      return parsed;
    }
  }

  const rateLimitReset =
    readHeaderValue(headers, "ratelimit-reset") ??
    readHeaderValue(headers, "x-ratelimit-reset");
  const parsedRateLimitReset = toFiniteNumber(rateLimitReset);
  if (parsedRateLimitReset !== undefined) {
    return Math.max(0, Math.ceil(parsedRateLimitReset));
  }

  const rateLimitCombined = readHeaderValue(headers, "ratelimit");
  if (rateLimitCombined) {
    const parsedFromCombined =
      parseRateLimitResetFromCombinedHeader(rateLimitCombined);
    if (parsedFromCombined !== undefined) {
      return parsedFromCombined;
    }
  }

  return undefined;
}

function extractRateLimitInfo(error: unknown): RateLimitInfo | null {
  if (isRouteErrorResponse(error)) {
    if (error.status !== 429) {
      return null;
    }

    return {
      backendMessage:
        typeof error.statusText === "string" &&
        error.statusText.trim().length > 0
          ? error.statusText
          : undefined,
    };
  }

  if (!isRecord(error)) {
    return null;
  }

  const response = error.response;
  if (!isRecord(response)) {
    return null;
  }

  const status = toFiniteNumber(response.status);
  if (status !== 429) {
    return null;
  }

  const data = response.data;
  const backendMessage =
    isRecord(data) &&
    typeof data.message === "string" &&
    data.message.trim().length > 0
      ? data.message.trim()
      : undefined;

  return {
    retryAfterSeconds: extractRetryAfterSeconds(response.headers),
    backendMessage,
  };
}

function formatDurationLabel(totalSeconds: number): string {
  const normalized = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(normalized / 60);
  const seconds = normalized % 60;

  if (minutes === 0) {
    return `${seconds}s`;
  }

  if (seconds === 0) {
    return `${minutes}m`;
  }

  return `${minutes}m ${seconds}s`;
}

export function RouteErrorBoundary() {
  const error = useRouteError();
  const rateLimitInfo = useMemo(() => extractRateLimitInfo(error), [error]);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<
    number | undefined
  >(rateLimitInfo?.retryAfterSeconds);

  useEffect(() => {
    setRetryAfterSeconds(rateLimitInfo?.retryAfterSeconds);
  }, [rateLimitInfo?.retryAfterSeconds]);

  useEffect(() => {
    if (
      !rateLimitInfo ||
      typeof rateLimitInfo.retryAfterSeconds !== "number" ||
      rateLimitInfo.retryAfterSeconds <= 0
    ) {
      return;
    }

    const timerId = window.setInterval(() => {
      setRetryAfterSeconds((currentValue) => {
        if (typeof currentValue !== "number") {
          return currentValue;
        }

        return currentValue > 0 ? currentValue - 1 : 0;
      });
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [rateLimitInfo]);

  if (rateLimitInfo) {
    const hasKnownCooldown =
      typeof retryAfterSeconds === "number" && retryAfterSeconds > 0;
    const countdownLabel =
      typeof retryAfterSeconds === "number"
        ? formatDurationLabel(retryAfterSeconds)
        : undefined;

    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="rounded-md border border-amber-200 bg-amber-50/80 p-5 shadow-sm sm:p-6">
          <h2 className="text-2xl font-black tracking-tight text-amber-900">
            Too many requests right now
          </h2>
          <p className="mt-2 text-sm text-amber-800/90">
            {rateLimitInfo.backendMessage ??
              "The server is temporarily throttling requests from this connection."}
          </p>
          <p className="mt-2 text-sm text-amber-900">
            {hasKnownCooldown && countdownLabel
              ? `Please wait ${countdownLabel}. This will recover automatically when the cooldown ends.`
              : "Please wait a moment. This will recover automatically when the request window resets."}
          </p>

          <div className="mt-4">
            <button
              type="button"
              className="inline-flex h-9 items-center rounded-md border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-70"
              disabled={hasKnownCooldown}
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.reload();
                }
              }}
            >
              {hasKnownCooldown && countdownLabel
                ? `Try again in ${countdownLabel}`
                : "Try again now"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isRouteErrorResponse(error)) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="rounded-md border border-red-200 bg-red-50/70 p-5 shadow-sm sm:p-6">
          <h2 className="text-2xl font-black tracking-tight text-red-800">
            Route Error {error.status}
          </h2>
          <p className="mt-2 text-sm text-red-700/90">{error.statusText}</p>
        </div>
      </div>
    );
  }

  const message = error instanceof Error ? error.message : "Unknown error";

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <div className="rounded-md border border-red-200 bg-red-50/70 p-5 shadow-sm sm:p-6">
        <h2 className="text-2xl font-black tracking-tight text-red-800">
          Something went wrong
        </h2>
        <p className="mt-2 text-sm text-red-700/90">{message}</p>
      </div>
    </div>
  );
}
