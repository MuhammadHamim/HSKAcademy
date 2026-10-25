import { useEffect, useRef, useState } from "react";
import { CheckCheck, Circle, Lock, MessageSquare, Send, Trash2, Unlock } from "lucide-react";
import { cn } from "@repo/utils";
import { countUnreadSupportMessages } from "@repo/utils";
import type { AdminActivitySummary, ISupportMessage, ISupportThread } from "@repo/types";
import { formatSupportTimestamp } from "../utils/support-format";

type SupportConversationPanelProps = {
  thread: ISupportThread;
  learnerActivity: AdminActivitySummary | null;
  checkingLearnerActivity: boolean;
  sending: boolean;
  togglingReplies: boolean;
  deletingMessageId: string;
  deletingConversation: boolean;
  onToggleReplies: (enabled: boolean) => void;
  onSendReply: (body: string) => Promise<boolean>;
  onDeleteMessage: (message: ISupportMessage) => void;
  onDeleteConversation: () => void;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase() || "L";
}

function formatLastVisit(value: string): string {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "unknown";
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - time) / 60_000));
  if (elapsedMinutes < 1) return "just now";
  if (elapsedMinutes < 60) return `${elapsedMinutes}m ago`;
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return `${elapsedHours}h ago`;
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) return `${elapsedDays}d ago`;
  return new Date(time).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function SupportConversationPanel({
  thread,
  learnerActivity,
  checkingLearnerActivity,
  sending,
  togglingReplies,
  deletingMessageId,
  deletingConversation,
  onToggleReplies,
  onSendReply,
  onDeleteMessage,
  onDeleteConversation,
}: SupportConversationPanelProps) {
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement | null>(null);
  const unread = countUnreadSupportMessages(
    thread.messages,
    "learner",
    thread.adminLastReadAt,
  );

  useEffect(() => {
    setDraft("");
  }, [thread._id]);

  useEffect(() => {
    const element = listRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [thread.messages.length]);

  async function handleSend() {
    const body = draft.trim();
    if (!body || sending) {
      return;
    }

    const sent = await onSendReply(body);
    if (sent) {
      setDraft("");
    }
  }

  return (
    <div className="flex min-h-[32rem] flex-col">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-black text-primary"
            aria-hidden
          >
            {getInitials(thread.userName)}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-foreground">
              {thread.userName}
            </h3>
            <p className="truncate text-xs text-muted-foreground">
              {thread.userEmail}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Circle size={7} fill="currentColor" className={learnerActivity?.isActive ? "text-emerald-500" : "text-muted-foreground/50"} aria-hidden />
              {learnerActivity?.isActive
                ? "Online"
                : learnerActivity
                  ? `Offline · Last visit ${formatLastVisit(learnerActivity.lastActivityAt)}`
                  : checkingLearnerActivity
                    ? "Checking learner status…"
                    : "Offline · Last visit unavailable"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unread > 0 ? (
            <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700">
              {unread} new {unread === 1 ? "reply" : "replies"}
            </span>
          ) : null}
          <span
            className={cn(
              "rounded-md border px-2 py-0.5 text-xs font-bold",
              thread.replyEnabled
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-border bg-muted text-muted-foreground",
            )}
          >
            {thread.replyEnabled ? "Replies on" : "Replies off"}
          </span>
          <button
            type="button"
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-destructive/30 px-2 text-xs font-bold text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={deletingConversation}
            onClick={onDeleteConversation}
            aria-label={`Delete conversation with ${thread.userName}`}
            title={`Delete the entire conversation with ${thread.userName}`}
          >
            <Trash2 size={13} aria-hidden />
            <span className="hidden sm:inline">Delete chat</span>
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {thread.replyEnabled ? (
            <Unlock size={13} aria-hidden />
          ) : (
            <Lock size={13} aria-hidden />
          )}
          <span className="font-semibold text-foreground">
            Learner replies {thread.replyEnabled ? "enabled" : "disabled"}
          </span>
          <span className="hidden sm:inline">
            Toggle applies to the learner instantly.
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={thread.replyEnabled}
          aria-label="Allow learner replies"
          disabled={togglingReplies}
          onClick={() => onToggleReplies(!thread.replyEnabled)}
          className={cn(
            "relative inline-flex h-6 w-11 cursor-pointer items-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50",
            thread.replyEnabled
              ? "border-emerald-500 bg-emerald-500"
              : "border-border bg-muted",
          )}
        >
          <span
            className={cn(
              "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
              thread.replyEnabled ? "translate-x-6" : "translate-x-1",
            )}
          />
        </button>
      </div>

      <div
        ref={listRef}
        className="custom-scrollbar max-h-[30rem] min-h-[18rem] flex-1 space-y-3 overflow-y-auto bg-muted/10 px-4 py-4"
      >
        {thread.messages.length === 0 ? (
          <div className="mt-10 text-center text-sm text-muted-foreground">
            <MessageSquare className="mx-auto mb-2 opacity-50" size={26} />
            No messages in this conversation yet.
          </div>
        ) : (
          thread.messages.map((message) => (
            <ConversationBubble
              key={message.id}
              message={message}
              learnerLastReadAt={thread.learnerLastReadAt}
              deleting={deletingMessageId === message.id}
              onDelete={onDeleteMessage}
            />
          ))
        )}
      </div>

      <div className="border-t border-border/60 p-4">
        <label
          htmlFor="admin-support-reply"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted-foreground"
        >
          Reply as support
        </label>
        <textarea
          id="admin-support-reply"
          className="min-h-20 w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm outline-none selection:bg-primary selection:text-primary-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
          value={draft}
          maxLength={2000}
          disabled={sending}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Reply to ${thread.userName}...`}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-muted-foreground">
            Admin replies are always allowed. The switch only controls learner
            replies.
          </p>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-muted-foreground">
              {draft.length}/2000
            </span>
            <button
              type="button"
              className="admin-button admin-button-primary justify-center gap-2"
              disabled={sending || !draft.trim()}
              onClick={() => void handleSend()}
            >
              <Send size={14} aria-hidden />
              {sending ? "Sending..." : "Send reply"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConversationBubble({
  message,
  learnerLastReadAt,
  deleting,
  onDelete,
}: {
  message: ISupportMessage;
  learnerLastReadAt?: string;
  deleting: boolean;
  onDelete: (message: ISupportMessage) => void;
}) {
  const isAdmin = message.author === "admin";
  const readThrough = learnerLastReadAt ? Date.parse(learnerLastReadAt) : Number.NaN;
  const isReadByLearner = isAdmin && Number.isFinite(readThrough) && Date.parse(message.createdAt) <= readThrough;

  return (
    <div className={isAdmin ? "flex justify-end" : "flex justify-start"}>
      <div className="group relative max-w-[85%]">
        <div
          className={cn(
            "rounded-lg border px-3.5 py-2.5 text-sm shadow-sm",
            isAdmin
              ? "border-sky-200/80 bg-sky-50/80 text-slate-800 dark:border-sky-800/60 dark:bg-sky-950/35 dark:text-slate-100"
              : "border-border/70 bg-muted/70 text-foreground",
          )}
        >
          <p
            className={cn(
              "mb-1 text-[10px] font-bold uppercase tracking-wider",
              isAdmin ? "text-primary-foreground/70" : "text-muted-foreground",
            )}
          >
            {isAdmin ? "Support team" : "Learner"} ·{" "}
            {formatSupportTimestamp(message.createdAt)}
          </p>
          <p className="whitespace-pre-wrap break-words leading-6 selection:bg-amber-300 selection:text-slate-950 dark:selection:bg-cyan-300 dark:selection:text-slate-950">
            {message.body}
          </p>
        </div>
        {isAdmin ? (
          <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted-foreground" title={isReadByLearner ? `Read at ${formatSupportTimestamp(learnerLastReadAt!)}` : "The learner has not read this message yet"}>
            <CheckCheck size={12} aria-hidden className={isReadByLearner ? "text-primary" : "text-muted-foreground/60"} />
            {isReadByLearner ? "Read" : "Not read"}
          </p>
        ) : null}

        <button
          type="button"
          className={cn(
            "absolute -top-1 z-10 inline-flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition hover:border-destructive/40 hover:text-destructive focus-visible:opacity-100 disabled:cursor-not-allowed disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100",
            isAdmin ? "-right-1" : "-left-1",
          )}
          onClick={() => onDelete(message)}
          disabled={deleting}
          aria-label="Delete message"
          title="Delete this message"
        >
          <Trash2 size={12} aria-hidden />
        </button>
      </div>
    </div>
  );
}
