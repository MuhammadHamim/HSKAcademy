import { Link } from "react-router";
import { ArrowLeft, RefreshCw, WifiOff } from "lucide-react";

export function ContentLoadError({
  onRetry,
  isRetrying = false,
}: {
  onRetry: () => void;
  isRetrying?: boolean;
}) {
  return (
    <section
      role="alert"
      className="rounded-xl border border-amber-200 bg-amber-50/80 p-5 shadow-sm dark:border-amber-700/60 dark:bg-amber-950/30"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-amber-200 bg-white text-amber-800 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200">
          <WifiOff size={19} aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-amber-950 dark:text-amber-100">
            Course content couldn’t load
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-amber-900/85 dark:text-amber-100/80">
            Check your internet connection and try again. Firebase may be
            unreachable on some networks, including networks in mainland China.
            If your network requires a VPN or proxy to reach Firebase, connect
            it and retry. Any lessons already downloaded to this device may
            still be available offline.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRetry}
              disabled={isRetrying}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-amber-800 bg-amber-800 px-3 text-sm font-semibold text-white transition hover:bg-amber-900 disabled:cursor-wait disabled:opacity-70 dark:border-amber-300 dark:bg-amber-300 dark:text-slate-950 dark:hover:bg-amber-200"
            >
              <RefreshCw
                size={14}
                aria-hidden
                className={isRetrying ? "animate-spin" : undefined}
              />
              {isRetrying ? "Retrying…" : "Try loading again"}
            </button>
            <Link
              to="/"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-950 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-100 dark:hover:bg-amber-950/70"
            >
              <ArrowLeft size={14} aria-hidden />
              Return home
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
