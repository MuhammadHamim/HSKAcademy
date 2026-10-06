import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { FeedbackCategory, ILearnerFeedback } from "@repo/types";
import { MessageSquare, RefreshCw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  isLearnerFeedbackUnread,
  markLearnerFeedbackReadInFirestore,
  notifyLearnerFeedbackRead,
  replyToLearnerFeedbackInFirestore,
  softDeleteLearnerFeedbackInFirestore,
  useLearnerFeedback,
} from "@/features/feedback/services/firestore-feedback.service";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  feature: "Feature request",
  bug: "Bug report",
  suggestion: "Suggestion",
  gratitude: "Thanks",
  other: "Other",
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function statusClass(status: ILearnerFeedback["status"]): string {
  if (status === "resolved") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }

  if (status === "reviewed") {
    return "border-sky-200 bg-sky-50 text-sky-800";
  }

  return "border-amber-200 bg-amber-50 text-amber-800";
}

export default function FeedbackPage() {
  const learner = useLearnerAuthStore((state) => state.user);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [activeId, setActiveId] = useState("");
  const markedReadRef = useRef(new Set<string>());
  const feedbackQuery = useLearnerFeedback(learner?._id ?? "");

  useEffect(() => {
    if (feedbackQuery.loading || feedbackQuery.error) {
      return;
    }

    const unreadItems = feedbackQuery.data.filter(
      (item) => isLearnerFeedbackUnread(item) && !markedReadRef.current.has(item._id),
    );
    if (unreadItems.length === 0) {
      return;
    }

    for (const item of unreadItems) {
      markedReadRef.current.add(item._id);
    }

    void Promise.all(
      unreadItems.map((item) => markLearnerFeedbackReadInFirestore(item._id)),
    )
      .then(() => {
        notifyLearnerFeedbackRead();
      })
      .catch(() => {
        for (const item of unreadItems) {
          markedReadRef.current.delete(item._id);
        }
      });
  }, [feedbackQuery.data, feedbackQuery.error, feedbackQuery.loading]);

  async function onReply(item: ILearnerFeedback) {
    const body = replyDrafts[item._id]?.trim() ?? "";
    if (!learner || body.length < 8) {
      toast.warning("Add more detail", {
        description: "Replies must be at least 8 characters.",
      });
      return;
    }

    try {
      setActiveId(item._id);
      await replyToLearnerFeedbackInFirestore(item._id, { body }, learner);
      setReplyDrafts((current) => ({ ...current, [item._id]: "" }));
      toast.success("Reply sent", {
        description: "Your additional details were added to the conversation.",
      });
      await feedbackQuery.refetch();
    } catch (error) {
      toast.error("Could not send reply", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setActiveId("");
    }
  }

  async function onRemove(item: ILearnerFeedback) {
    if (!window.confirm("Remove this feedback from your history?")) {
      return;
    }

    try {
      setActiveId(item._id);
      await softDeleteLearnerFeedbackInFirestore(item._id);
      toast.success("Feedback removed", {
        description: "The support team can still access the record.",
      });
      await feedbackQuery.refetch();
    } catch (error) {
      toast.error("Could not remove feedback", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setActiveId("");
    }
  }

  return (
    <div className="grid gap-5" data-motion-item>
      <header className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-red-600">
              Support inbox
            </p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-stone-900">
              My feedback
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">
              Follow up on your reports, read updates from the team, and add details when needed.
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex h-9 items-center rounded-md border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700 hover:border-red-200 hover:text-red-700"
          >
            Back to learning
          </Link>
        </div>
      </header>

      {feedbackQuery.error ? (
        <section className="rounded-md border border-rose-200 bg-rose-50 p-5 text-rose-900 shadow-sm">
          <h2 className="text-base font-bold">We could not load your feedback</h2>
          <p className="mt-1 text-sm">
            Your feedback is still safe. Check your connection and try again.
          </p>
          <button
            type="button"
            className="mt-4 inline-flex h-9 items-center gap-2 rounded-md border border-rose-300 bg-white px-3 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            onClick={() => void feedbackQuery.refetch()}
          >
            <RefreshCw size={15} aria-hidden />
            Try again
          </button>
        </section>
      ) : null}

      {feedbackQuery.loading ? (
        <section className="rounded-md border border-stone-200/80 bg-white/90 p-5 text-sm text-stone-600 shadow-sm">
          Loading your feedback...
        </section>
      ) : null}

      {!feedbackQuery.loading && !feedbackQuery.error && feedbackQuery.data.length === 0 ? (
        <section className="rounded-md border border-dashed border-stone-300 bg-white/80 p-8 text-center shadow-sm">
          <MessageSquare className="mx-auto text-stone-400" size={28} aria-hidden />
          <h2 className="mt-3 text-lg font-bold text-stone-900">No feedback yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-stone-600">
            Use the Feedback button in the navigation when you have a question, idea, or problem to report.
          </p>
        </section>
      ) : null}

      <div className="grid gap-4">
        {feedbackQuery.data.map((item) => {
          const isActive = activeId === item._id;

          return (
            <article key={item._id} className="rounded-md border border-stone-200/80 bg-white/90 p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs font-bold text-stone-700">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    <span className={`rounded-md border px-2 py-1 text-xs font-bold capitalize ${statusClass(item.status)}`}>
                      {item.status}
                    </span>
                    {isLearnerFeedbackUnread(item) ? (
                      <span className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-700">
                        New update
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-xs text-stone-500">Submitted {formatDate(item.createdAt)}</p>
                </div>
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-stone-200 px-2.5 text-xs font-semibold text-stone-600 hover:border-rose-200 hover:text-rose-700 disabled:opacity-50"
                  disabled={isActive}
                  onClick={() => void onRemove(item)}
                >
                  <Trash2 size={14} aria-hidden />
                  Remove
                </button>
              </div>

              <p className="mt-4 whitespace-pre-wrap rounded-md border border-stone-200 bg-stone-50/70 p-3 text-sm leading-6 text-stone-800">
                {item.message}
              </p>

              {item.messages.length > 0 ? (
                <div className="mt-4 space-y-2 border-l-2 border-red-200 pl-3">
                  {item.messages.map((entry) => (
                    <div key={entry.id} className="rounded-md border border-stone-200 bg-white p-3">
                      <div className="flex flex-wrap justify-between gap-2 text-xs font-bold text-stone-500">
                        <span>{entry.author === "admin" ? "Support team" : "You"}</span>
                        <span>{formatDate(entry.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-stone-800">{entry.body}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {item.adminNote ? (
                <p className="mt-3 rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
                  <strong>Support note:</strong> {item.adminNote}
                </p>
              ) : null}

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <textarea
                  className="min-h-16 flex-1 resize-y rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                  value={replyDrafts[item._id] ?? ""}
                  disabled={isActive}
                  maxLength={2000}
                  onChange={(event) => {
                    setReplyDrafts((current) => ({
                      ...current,
                      [item._id]: event.target.value,
                    }));
                  }}
                  placeholder="Add details or reply to the support team..."
                />
                <button
                  type="button"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-red-700 bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50 sm:self-end"
                  disabled={isActive || !(replyDrafts[item._id] ?? "").trim()}
                  onClick={() => void onReply(item)}
                >
                  <Send size={15} aria-hidden />
                  Reply
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}