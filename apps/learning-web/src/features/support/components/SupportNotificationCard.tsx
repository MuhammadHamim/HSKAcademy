import { useCallback, useEffect, useRef } from "react";
import { MessageCircle, X } from "lucide-react";

const AUTO_DISMISS_MS = 6_500;

export type SupportNotification = {
  key: string;
  body: string;
  count: number;
};

type SupportNotificationCardProps = {
  notification: SupportNotification;
  onDismiss: (key: string) => void;
  onOpen: () => void;
};

export function SupportNotificationCard({
  notification,
  onDismiss,
  onOpen,
}: SupportNotificationCardProps) {
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onDismiss(notification.key);
    }, AUTO_DISMISS_MS);
  }, [clearTimer, notification.key, onDismiss]);

  useEffect(() => {
    startTimer();
    return clearTimer;
  }, [clearTimer, startTimer]);

  return (
    <article
      className="pointer-events-auto relative w-full overflow-hidden rounded-[22px] border border-white/70 bg-white/90 shadow-[0_18px_50px_-12px_rgba(15,23,42,0.45)] backdrop-blur-2xl dark:border-white/10 dark:bg-slate-900/90"
      onMouseEnter={clearTimer}
      onMouseLeave={startTimer}
      onFocus={clearTimer}
      onBlur={startTimer}
    >
      <button
        type="button"
        className="flex w-full cursor-pointer items-start gap-3 p-3.5 pr-10 text-left"
        onClick={onOpen}
      >
        <span
          className="support-notification-icon grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-linear-to-br from-red-500 via-rose-500 to-red-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(225,29,72,0.35)]"
          aria-hidden
        >
          <MessageCircle size={20} strokeWidth={2.1} />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-stone-500 dark:text-slate-400">
              HSK Academy Support
            </span>
            <span className="shrink-0 text-[10px] font-medium text-stone-400 dark:text-slate-500">
              now
            </span>
          </span>

          <span className="mt-1 block truncate text-sm font-extrabold text-stone-900 dark:text-slate-50">
            Support team
            {notification.count > 1 ? (
              <span className="ml-1.5 rounded-md bg-red-500/10 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:bg-red-400/15 dark:text-red-300">
                {notification.count} new
              </span>
            ) : null}
          </span>

          <span className="mt-0.5 line-clamp-2 block break-words text-[13px] leading-5 text-stone-600 dark:text-slate-300">
            {notification.body}
          </span>
        </span>
      </button>

      <button
        type="button"
        className="absolute right-2 top-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-stone-900/5 text-stone-500 transition hover:bg-stone-900/10 hover:text-stone-800 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/20 dark:hover:text-white"
        onClick={() => onDismiss(notification.key)}
        aria-label="Dismiss support message notification"
      >
        <X size={13} aria-hidden />
      </button>

      <span
        aria-hidden
        className="support-notification-shimmer pointer-events-none absolute inset-0 z-20"
      />
    </article>
  );
}
