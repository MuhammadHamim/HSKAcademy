import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Link,
  isRouteErrorResponse,
  useNavigate,
  useRouteError,
} from "react-router";
import { ArrowLeft, BookOpen, RefreshCw, WifiOff } from "lucide-react";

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
  const navigate = useNavigate();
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

  const status = isRouteErrorResponse(error) ? error.status : undefined;
  const rawMessage = isRouteErrorResponse(error)
    ? `${error.statusText} ${typeof error.data === "string" ? error.data : ""}`
    : error instanceof Error
      ? `${error.name} ${error.message}`
      : String(error ?? "");
  const isConnectionError =
    /failed to fetch|network|unavailable|deadline-exceeded|offline|firebase.*(timeout|error)/i.test(
      rawMessage,
    );
  const isUnauthenticatedError = /unauthenticated|auth\/user-not-found/i.test(
    rawMessage,
  );
  const isPermissionError = /permission-denied|insufficient permissions/i.test(
    rawMessage,
  );

  if (status === 404) {
    return (
      <ErrorScreen
        icon={<BookOpen size={22} aria-hidden />}
        eyebrow="404 · Page not found"
        title="We couldn’t find that page"
        description="The link may be out of date, or this course or page may no longer be available. Go back to where you came from or browse the course catalog."
        primaryLabel="Go back"
        onPrimary={() => navigate(-1)}
        secondary={
          <Link to="/courses" className={secondaryButtonClass}>
            <BookOpen size={15} aria-hidden /> Browse courses
          </Link>
        }
      />
    );
  }

  if (isConnectionError) {
    return (
      <ErrorScreen
        icon={<WifiOff size={22} aria-hidden />}
        eyebrow="Connection problem"
        title="We couldn’t reach the learning service"
        description="Your internet connection may be offline or temporarily unstable. Firebase services can also be unreachable on some networks, including networks in mainland China. Reconnect and retry; if your network requires a VPN or proxy to reach Firebase, connect it first. Previously downloaded lessons may still be available offline."
        primaryLabel="Reload and try again"
        onPrimary={() => window.location.reload()}
        secondary={
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={15} aria-hidden /> Go back
          </button>
        }
      />
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    isUnauthenticatedError ||
    isPermissionError
  ) {
    const needsSignIn = status === 401 || isUnauthenticatedError;
    return (
      <ErrorScreen
        icon={<BookOpen size={22} aria-hidden />}
        eyebrow={`Access issue${status ? ` · ${status}` : ""}`}
        title={
          needsSignIn
            ? "Please sign in to continue"
            : "You can’t open this page"
        }
        description={
          needsSignIn
            ? "Your sign-in may have expired. Sign in again, then reopen this page."
            : "Your account may not have access to this content. Go back and choose another lesson, or return to the course catalog."
        }
        primaryLabel="Go back"
        onPrimary={() => navigate(-1)}
        secondary={
          <Link
            to={needsSignIn ? "/login" : "/courses"}
            className={secondaryButtonClass}
          >
            {needsSignIn ? "Sign in" : "Browse courses"}
          </Link>
        }
      />
    );
  }

  if (status === 400) {
    return (
      <ErrorScreen
        icon={<BookOpen size={22} aria-hidden />}
        eyebrow="Invalid link · 400"
        title="This link doesn’t look right"
        description="The page address is incomplete or invalid. Go back and open the page again from your course."
        primaryLabel="Go back"
        onPrimary={() => navigate(-1)}
        secondary={
          <Link to="/courses" className={secondaryButtonClass}>
            Browse courses
          </Link>
        }
      />
    );
  }

  const isServerError = status !== undefined && status >= 500;
  return (
    <ErrorScreen
      icon={<RefreshCw size={22} aria-hidden />}
      eyebrow={
        isServerError ? `Service problem · ${status}` : "Unexpected problem"
      }
      title={
        isServerError
          ? "The service is having a temporary problem"
          : "Something didn’t load correctly"
      }
      description={
        isServerError
          ? "Please reload in a moment. If the problem continues, go back and try a different page."
          : "Please reload this page. If it still does not work, go back to the previous page."
      }
      primaryLabel="Reload page"
      onPrimary={() => window.location.reload()}
      secondary={
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={15} aria-hidden /> Go back
        </button>
      }
    />
  );
}

const primaryButtonClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-teal-700 bg-teal-700 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700";
const secondaryButtonClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700";

function ErrorScreen({
  icon,
  eyebrow,
  title,
  description,
  primaryLabel,
  onPrimary,
  secondary,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondary: ReactNode;
}) {
  return (
    <main className="mx-auto grid min-h-[55vh] w-full max-w-4xl place-items-center px-4 py-10 sm:px-6">
      <section className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-900/5 sm:p-9 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-5 grid h-12 w-12 place-items-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-700 dark:bg-teal-950 dark:text-teal-200">
          {icon}
        </div>
        <p className="text-xs font-black uppercase tracking-[0.14em] text-teal-700 dark:text-teal-300">
          {eyebrow}
        </p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          {title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          {description}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className={primaryButtonClass}
            onClick={onPrimary}
          >
            {primaryLabel}
          </button>
          {secondary}
        </div>
      </section>
    </main>
  );
}

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <ErrorScreen
      icon={<BookOpen size={22} aria-hidden />}
      eyebrow="404 · Page not found"
      title="This page isn’t here"
      description="The address may be incorrect or the page may have moved. Return to the course catalog to find what you need."
      primaryLabel="Browse courses"
      onPrimary={() => navigate("/courses", { replace: true })}
      secondary={
        <Link to="/" className={secondaryButtonClass}>
          Go to home
        </Link>
      }
    />
  );
}
