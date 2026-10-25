import { useEffect, useRef, useState } from "react";
import { LifeBuoy, Lock, MessageSquare, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import type { ISupportMessage } from "@repo/types";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useSupportInboxActions } from "../hooks/useSupportInbox";
import { useSupportInboxStore } from "../stores/support-inbox.store";

type SupportMessagesPanelProps = {
  active: boolean;
};

function formatMessageTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SupportMessagesPanel({ active }: SupportMessagesPanelProps) {
  const learner = useLearnerAuthStore((state) => state.user);
  const thread = useSupportInboxStore((state) => state.thread);
  const loading = useSupportInboxStore((state) => state.loading);
  const error = useSupportInboxStore((state) => state.error);
  const unreadCount = useSupportInboxStore((state) => state.unreadCount);
  const { markRead, sendReply } = useSupportInboxActions();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const replyEnabled = thread?.replyEnabled === true;
  const messages = thread?.messages ?? [];

  useEffect(() => {
    if (!active || unreadCount <= 0) {
      return;
    }

    const attemptMarkRead = () => {
      if (document.visibilityState !== "visible") {
        return;
      }

      void markRead().catch(() => {
        // The unread badge stays until the next successful write.
      });
    };

    attemptMarkRead();
    document.addEventListener("visibilitychange", attemptMarkRead);

    return () => {
      document.removeEventListener("visibilitychange", attemptMarkRead);
    };
  }, [active, markRead, unreadCount]);

  useEffect(() => {
    const element = listRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages.length]);

  async function onSend() {
    const body = draft.trim();
    if (!body || sending) {
      return;
    }

    if (!learner) {
      toast.info("Sign in to reply", {
        description: "Please sign in again before sending a message.",
      });
      return;
    }

    try {
      setSending(true);
      await sendReply(body, learner);
      setDraft("");
    } catch (caughtError) {
      toast.error("Could not send message", {
        description:
          caughtError instanceof Error
            ? caughtError.message
            : "Please try again.",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-md border border-stone-200/80 bg-white/90 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 bg-linear-to-r from-red-50/80 via-white to-white px-4 py-4 dark:border-slate-700/80 dark:from-red-950/40 dark:via-slate-900 dark:to-slate-900 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-linear-to-br from-red-500 to-rose-600 text-white shadow-sm"
            aria-hidden
          >
            <LifeBuoy size={22} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-black text-stone-900 dark:text-slate-100">
              HSK Academy Support
            </h2>
            <p className="truncate text-xs text-stone-500 dark:text-slate-400">
              Direct messages from the support team
            </p>
          </div>
        </div>

        <span
          className={[
            "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold",
            replyEnabled
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200"
              : "border-stone-200 bg-stone-50 text-stone-600 dark:border-slate-600 dark:bg-slate-800/70 dark:text-slate-300",
          ].join(" ")}
        >
          {replyEnabled ? (
            <MessageSquare size={13} aria-hidden />
          ) : (
            <Lock size={13} aria-hidden />
          )}
          {replyEnabled ? "Replies open" : "Replies closed"}
        </span>
      </header>

      {error ? (
        <div className="m-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-200">
          <p className="font-bold">We could not load your messages</p>
          <p className="mt-1 text-rose-800 dark:text-rose-200/90">
            Check your connection. Messages will sync automatically when you are
            back online.
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
            <RefreshCw size={13} aria-hidden />
            Reconnecting in the background
          </p>
        </div>
      ) : null}

      <div
        ref={listRef}
        className="custom-scrollbar max-h-[30rem] min-h-[16rem] overflow-y-auto bg-stone-50/60 px-4 py-5 dark:bg-slate-950/40 sm:px-5"
      >
        {loading && messages.length === 0 ? (
          <div className="mt-10 text-center text-sm text-stone-500 dark:text-slate-400">
            Loading your messages...
          </div>
        ) : null}

        {!loading && !error && messages.length === 0 ? (
          <div className="mx-auto mt-8 max-w-sm text-center">
            <MessageSquare
              className="mx-auto text-stone-400 dark:text-slate-500"
              size={30}
              aria-hidden
            />
            <h3 className="mt-3 text-base font-bold text-stone-900 dark:text-slate-100">
              No messages yet
            </h3>
            <p className="mt-1 text-sm leading-6 text-stone-600 dark:text-slate-300">
              When the support team sends you a direct message, it will appear
              here instantly. You can also reach them from your feedback
              history.
            </p>
          </div>
        ) : null}

        <div className="space-y-3">
          {messages.map((message) => (
            <SupportMessageBubble key={message.id} message={message} />
          ))}
        </div>
      </div>

      <div className="border-t border-stone-200/80 bg-white px-4 py-4 dark:border-slate-700/80 dark:bg-slate-900 sm:px-5">
        {replyEnabled ? (
          <>
            <label
              htmlFor="learner-support-reply"
              className="mb-1.5 block text-xs font-bold uppercase tracking-[0.12em] text-stone-500 dark:text-slate-400"
            >
              Reply to support
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <textarea
                id="learner-support-reply"
                className="min-h-20 flex-1 resize-y rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100 dark:border-slate-600 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-red-400/70 dark:focus:ring-red-500/20"
                value={draft}
                maxLength={2000}
                disabled={sending}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a reply to the support team..."
              />
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-red-700 bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-50 sm:self-end"
                disabled={sending || !draft.trim()}
                onClick={() => void onSend()}
              >
                <Send size={15} aria-hidden />
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
            <p className="mt-1 text-right text-[11px] text-stone-400 dark:text-slate-500">
              {draft.length}/2000
            </p>
          </>
        ) : (
          <div className="flex items-start gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
            <Lock size={15} className="mt-0.5 shrink-0" aria-hidden />
            <p>
              Support has turned off replies for this conversation. You can
              still read every message here, and the reply box will unlock
              automatically if support reopens it.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function SupportMessageBubble({ message }: { message: ISupportMessage }) {
  const isAdmin = message.author === "admin";

  return (
    <div className={isAdmin ? "flex justify-start" : "flex justify-end"}>
      <div
        className={[
          "support-message-bubble max-w-[85%] rounded-2xl border px-3.5 py-2.5 shadow-sm sm:max-w-[75%]",
          isAdmin
            ? "rounded-bl-md border-stone-200 bg-stone-100 text-stone-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100"
            : "rounded-br-md border-red-300/70 bg-rose-100 text-rose-950 dark:border-rose-400/30 dark:bg-rose-950/55 dark:text-rose-50",
        ].join(" ")}
      >
        <p
          className={[
            "mb-1 text-[10px] font-bold uppercase tracking-[0.1em]",
            isAdmin ? "text-stone-500 dark:text-slate-400" : "text-rose-700 dark:text-rose-200",
          ].join(" ")}
        >
          {isAdmin ? "Support team" : "You"}
        </p>
        <p className="whitespace-pre-wrap break-words text-sm leading-6">
          {message.body}
        </p>
        <p
          className={[
            "mt-1 text-right text-[10px]",
            isAdmin ? "text-stone-500 dark:text-slate-400" : "text-rose-700/80 dark:text-rose-200/80",
          ].join(" ")}
        >
          {formatMessageTime(message.createdAt)}
        </p>
      </div>
    </div>
  );
}
