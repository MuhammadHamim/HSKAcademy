import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { MessageCircle, X } from "lucide-react";
import { isSupportMessageUnread } from "@repo/utils";
import { useSupportInboxStore } from "../stores/support-inbox.store";

const SUPPORT_MESSAGES_PATH = "/feedback?tab=messages";
const NOTIFIED_SESSION_KEY = "hsk-support-notified-message-ids";
const MAX_NOTIFIED_IDS = 200;
const AUTO_DISMISS_MS = 6_500;
const MAX_VISIBLE_NOTIFICATIONS = 3;

type SupportNotification = {
  key: string;
  body: string;
  count: number;
};

function readNotifiedIds(): Set<string> {
  if (typeof window === "undefined") {
    return new Set();
  }

  try {
    const raw = window.sessionStorage.getItem(NOTIFIED_SESSION_KEY);
    if (!raw) {
      return new Set();
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return new Set();
    }

    return new Set(
      parsed.filter((value): value is string => typeof value === "string"),
    );
  } catch {
    return new Set();
  }
}

function persistNotifiedIds(ids: Set<string>): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.setItem(
      NOTIFIED_SESSION_KEY,
      JSON.stringify(Array.from(ids).slice(-MAX_NOTIFIED_IDS)),
    );
  } catch {
    // Session storage can be unavailable in private browsing modes.
  }
}

export function SupportNotificationStack() {
  const location = useLocation();
  const navigate = useNavigate();
  const thread = useSupportInboxStore((state) => state.thread);
  const learnerId = useSupportInboxStore((state) => state.learnerId);
  const [notifications, setNotifications] = useState<SupportNotification[]>([]);
  const [isDocumentVisible, setIsDocumentVisible] = useState(
    () =>
      typeof document === "undefined" || document.visibilityState === "visible",
  );
  const notifiedIdsRef = useRef<Set<string> | null>(null);

  if (!notifiedIdsRef.current) {
    notifiedIdsRef.current = readNotifiedIds();
  }

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsDocumentVisible(document.visibilityState === "visible");
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const isViewingMessages =
    location.pathname === "/feedback" &&
    new URLSearchParams(location.search).get("tab") === "messages";

  useEffect(() => {
    if (!learnerId || !thread || !isDocumentVisible) {
      return;
    }

    const notifiedIds = notifiedIdsRef.current;
    if (!notifiedIds) {
      return;
    }

    const unreadMessages = thread.messages.filter(
      (message) =>
        message.author === "admin" &&
        !notifiedIds.has(message.id) &&
        isSupportMessageUnread(message, thread.learnerLastReadAt),
    );

    if (unreadMessages.length === 0) {
      return;
    }

    for (const message of unreadMessages) {
      notifiedIds.add(message.id);
    }
    persistNotifiedIds(notifiedIds);

    if (isViewingMessages) {
      return;
    }

    const latest = unreadMessages[unreadMessages.length - 1];
    if (!latest) {
      return;
    }

    setNotifications((current) => {
      if (current.some((item) => item.key === latest.id)) {
        return current;
      }

      return [
        ...current,
        {
          key: latest.id,
          body: latest.body,
          count: unreadMessages.length,
        },
      ].slice(-MAX_VISIBLE_NOTIFICATIONS);
    });
  }, [isDocumentVisible, isViewingMessages, learnerId, thread]);

  const dismiss = useCallback((key: string) => {
    setNotifications((current) => current.filter((item) => item.key !== key));
  }, []);

  const openInbox = useCallback(() => {
    setNotifications([]);
    navigate(SUPPORT_MESSAGES_PATH);
  }, [navigate]);

  if (!learnerId || notifications.length === 0) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed inset-x-3 top-3 z-[100] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:items-end"
      aria-live="polite"
      aria-atomic="false"
    >
      {notifications.map((notification) => (
        <SupportNotificationCard
          key={notification.key}
          notification={notification}
          onDismiss={dismiss}
          onOpen={openInbox}
        />
      ))}
    </div>
  );
}

type SupportNotificationCardProps = {
  notification: SupportNotification;
  onDismiss: (key: string) => void;
  onOpen: () => void;
};

function SupportNotificationCard({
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
      className="support-notification-in pointer-events-auto relative w-full max-w-[22rem] overflow-hidden rounded-[22px] border border-white/70 bg-white/90 shadow-[0_18px_50px_-12px_rgba(15,23,42,0.45)] backdrop-blur-2xl dark:border-white/10 dark:bg-slate-900/90"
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
          className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-linear-to-br from-red-500 via-rose-500 to-red-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(225,29,72,0.35)]"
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

          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-5 text-stone-600 dark:text-slate-300">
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
    </article>
  );
}
