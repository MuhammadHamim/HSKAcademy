import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { isSupportMessageUnread } from "@repo/utils";
import { useSupportInboxStore } from "../stores/support-inbox.store";
import {
  playSupportNotificationAlert,
  primeSupportNotificationAudio,
} from "../utils/notification-feedback";
import {
  SupportNotificationCard,
  type SupportNotification,
} from "./SupportNotificationCard";

const SUPPORT_MESSAGES_PATH = "/feedback?tab=messages";
const NOTIFIED_SESSION_KEY = "hsk-support-notified-message-ids";
const MAX_NOTIFIED_IDS = 200;
const MAX_VISIBLE_NOTIFICATIONS = 3;
const ALERT_THROTTLE_MS = 1_200;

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
  const snapshotStateRef = useRef({ learnerId: "", received: false });
  const lastAlertAtRef = useRef(0);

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

  useEffect(() => {
    if (!thread) {
      setNotifications([]);
    }
  }, [thread]);

  useEffect(() => {
    const prime = () => primeSupportNotificationAudio();
    const passiveOnce = { once: true, passive: true } as const;

    window.addEventListener("pointerdown", prime, passiveOnce);
    window.addEventListener("touchstart", prime, passiveOnce);
    window.addEventListener("keydown", prime, { once: true });

    return () => {
      window.removeEventListener("pointerdown", prime);
      window.removeEventListener("touchstart", prime);
      window.removeEventListener("keydown", prime);
    };
  }, []);

  const isViewingMessages =
    location.pathname === "/feedback" &&
    new URLSearchParams(location.search).get("tab") === "messages";

  useEffect(() => {
    if (!learnerId) {
      snapshotStateRef.current = { learnerId: "", received: false };
      return;
    }

    if (snapshotStateRef.current.learnerId !== learnerId) {
      snapshotStateRef.current = { learnerId, received: false };
    }

    const isFirstSnapshot = !snapshotStateRef.current.received;
    snapshotStateRef.current.received = true;

    if (!thread || !isDocumentVisible) {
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

    const now = Date.now();
    if (!isFirstSnapshot && now - lastAlertAtRef.current >= ALERT_THROTTLE_MS) {
      lastAlertAtRef.current = now;
      playSupportNotificationAlert();
    }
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
      className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[100] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:items-end"
      aria-live="polite"
      aria-atomic="false"
    >
      {notifications.map((notification) => (
        <div
          key={notification.key}
          className="support-notification-in relative w-full max-w-[22rem]"
        >
          <span
            aria-hidden
            className="support-notification-aura pointer-events-none absolute -inset-4 rounded-[34px]"
          />
          <span aria-hidden className="support-notification-ring" />
          <SupportNotificationCard
            notification={notification}
            onDismiss={dismiss}
            onOpen={openInbox}
          />
        </div>
      ))}
    </div>
  );
}
