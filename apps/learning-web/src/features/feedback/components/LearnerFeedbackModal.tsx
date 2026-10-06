import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { FEEDBACK_CATEGORIES, type FeedbackCategory } from "@repo/types";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import {
  replyToLearnerFeedbackInFirestore,
  softDeleteLearnerFeedbackInFirestore,
  submitLearnerFeedbackToFirestore,
  useLearnerFeedback,
} from "@/features/feedback/services/firestore-feedback.service";
import {
  isFirebaseAccessToken,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

type LearnerFeedbackModalProps = {
  open: boolean;
  sourcePath: string;
  onOpenChange: (nextOpen: boolean) => void;
};

type FeedbackDraft = {
  category: FeedbackCategory;
  message: string;
};

type FeedbackSubmitToast = {
  title: string;
  description: string;
  variant: "error" | "warning" | "info";
};

const INITIAL_DRAFT: FeedbackDraft = {
  category: "suggestion",
  message: "",
};

const MIN_MESSAGE_LENGTH = 8;

const CATEGORY_COPY: Record<
  FeedbackCategory,
  {
    label: string;
    hint: string;
  }
> = {
  feature: {
    label: "Feature Request",
    hint: "Tell us what capability would make learning easier.",
  },
  bug: {
    label: "Bug Report",
    hint: "Share what broke and how we can reproduce it.",
  },
  suggestion: {
    label: "Suggestion",
    hint: "Propose any improvement in flow, content, or UX.",
  },
  gratitude: {
    label: "Gratitude / Thanks",
    hint: "Share what you loved so we can keep improving it.",
  },
  other: {
    label: "Other",
    hint: "Anything else you want us to know.",
  },
};

function resolveFeedbackSubmitToast(error: unknown): FeedbackSubmitToast {
  const firebaseCode =
    typeof error === "object" && error !== null && "code" in error
      ? (error as { code?: unknown }).code
      : undefined;

  if (
    firebaseCode === "permission-denied" ||
    firebaseCode === "unauthenticated"
  ) {
    return {
      title: "Sign in required",
      description: "Your session has expired. Please sign in and try again.",
      variant: "info",
    };
  }

  if (
    firebaseCode === "unavailable" ||
    firebaseCode === "deadline-exceeded" ||
    firebaseCode === "resource-exhausted"
  ) {
    return {
      title: "Connection issue",
      description:
        "We could not send your feedback right now. Please check your internet and try again.",
      variant: "error",
    };
  }

  const messageText = error instanceof Error ? error.message.toLowerCase() : "";

  if (messageText.includes("signed-in learner profile")) {
    return {
      title: "Sign in required",
      description: "Please sign in again before sending feedback.",
      variant: "info",
    };
  }

  if (messageText.includes("at least") || messageText.includes("at most")) {
    return {
      title: "Review your message",
      description: "Please keep your feedback between 8 and 2000 characters.",
      variant: "warning",
    };
  }

  if (messageText.includes("category is invalid")) {
    return {
      title: "Select a feedback type",
      description: "Please choose a feedback type and try again.",
      variant: "warning",
    };
  }

  return {
    title: "Could not send feedback",
    description: "Please try again in a moment.",
    variant: "error",
  };
}

export function LearnerFeedbackModal({
  open,
  sourcePath,
  onOpenChange,
}: LearnerFeedbackModalProps) {
  const rawAccessToken = useLearnerAuthStore((state) =>
    state.accessToken.trim(),
  );
  const learner = useLearnerAuthStore((state) => state.user);
  const [draft, setDraft] = useState<FeedbackDraft>(INITIAL_DRAFT);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [activeActionId, setActiveActionId] = useState("");
  const feedbackQuery = useLearnerFeedback(learner?._id ?? "");
  const previousFeedbackState = useRef<Map<string, string> | null>(null);

  const selectedCategoryCopy = useMemo(
    () => CATEGORY_COPY[draft.category],
    [draft.category],
  );

  useEffect(() => {
    const nextState = new Map(
      feedbackQuery.data.map((item) => [
        item._id,
        `${item.status}:${item.messages.map((entry) => entry.id).join(",")}`,
      ]),
    );

    if (previousFeedbackState.current) {
      const changedItem = feedbackQuery.data.find((item) => {
        const previous = previousFeedbackState.current?.get(item._id);
        return previous && previous !== nextState.get(item._id);
      });

      if (changedItem) {
        toast.info("Feedback updated", {
          description: "The support team added an update to your feedback.",
        });
      }
    }

    previousFeedbackState.current = nextState;
  }, [feedbackQuery.data]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isSubmitting, onOpenChange, open]);

  if (!open) {
    return null;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const message = draft.message.trim();
    if (message.length < MIN_MESSAGE_LENGTH) {
      toast.warning("Add more details", {
        description:
          "Please write at least 8 characters so we can understand your feedback.",
      });
      return;
    }

    const canUseFirestoreSubmission =
      isFirebaseAccessToken(rawAccessToken) && Boolean(learner?._id);

    if (!canUseFirestoreSubmission) {
      toast.info("Sign in to send feedback", {
        description: "Please sign in before sending feedback.",
      });
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        category: draft.category,
        message,
        sourcePath,
      };

      if (!learner) {
        throw new Error("A signed-in learner profile is required.");
      }

      await submitLearnerFeedbackToFirestore(payload, learner);

      toast.success("Feedback sent", {
        description: "Thanks for sharing. Your feedback now appears below.",
      });

      setDraft(INITIAL_DRAFT);
    } catch (error) {
      const toastMessage = resolveFeedbackSubmitToast(error);

      if (toastMessage.variant === "info") {
        toast.info(toastMessage.title, {
          description: toastMessage.description,
        });
      } else if (toastMessage.variant === "warning") {
        toast.warning(toastMessage.title, {
          description: toastMessage.description,
        });
      } else {
        toast.error(toastMessage.title, {
          description: toastMessage.description,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onReply(feedbackId: string) {
    const body = replyDrafts[feedbackId]?.trim() ?? "";
    if (!learner || body.length < MIN_MESSAGE_LENGTH) {
      toast.warning("Add more detail", {
        description: "Replies must be at least 8 characters.",
      });
      return;
    }

    try {
      setActiveActionId(feedbackId);
      await replyToLearnerFeedbackInFirestore(feedbackId, { body }, learner);
      setReplyDrafts((current) => ({ ...current, [feedbackId]: "" }));
      toast.success("Reply sent");
    } catch (error) {
      toast.error("Could not send reply", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setActiveActionId("");
    }
  }

  async function onDelete(feedbackId: string) {
    if (!window.confirm("Temporarily remove this feedback from your history?")) {
      return;
    }

    try {
      setActiveActionId(feedbackId);
      await softDeleteLearnerFeedbackInFirestore(feedbackId);
      toast.success("Feedback removed", {
        description: "The support team can still see the record.",
      });
    } catch (error) {
      toast.error("Could not remove feedback", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setActiveActionId("");
    }
  }

  function formatDate(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Recently"
      : date.toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
  }

  return (
    <div
      className="fixed inset-0 z-500 flex items-center justify-center bg-black/45 p-3 backdrop-blur-[1px] sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onOpenChange(false);
        }
      }}
    >
      <section
        className="w-full max-w-xl rounded-md border border-border bg-card p-4 shadow-2xl sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="learner-feedback-title"
      >
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="learner-feedback-title"
              className="text-lg font-bold text-foreground"
            >
              Share Feedback
            </h2>
            <p className="text-sm text-muted-foreground">
              Report a bug, suggest a feature, or send appreciation.
            </p>
          </div>

          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
            onClick={() => {
              onOpenChange(false);
            }}
            disabled={isSubmitting}
            aria-label="Close feedback modal"
          >
            <X size={16} />
          </button>
        </header>

        {feedbackQuery.error ? (
          <p className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            We could not load your previous feedback right now.
          </p>
        ) : null}

        {feedbackQuery.loading ? (
          <p className="mb-4 text-sm text-muted-foreground">Loading your feedback...</p>
        ) : null}

        {feedbackQuery.data.length > 0 ? (
          <section className="mb-5 max-h-72 space-y-3 overflow-y-auto rounded-md border border-border/60 bg-background/60 p-3" aria-label="Your feedback">
            <h3 className="text-sm font-semibold text-foreground">Your feedback</h3>
            {feedbackQuery.data.map((item) => {
              const isActive = activeActionId === item._id;
              return (
                <article key={item._id} className="space-y-2 rounded-md border border-border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {CATEGORY_COPY[item.category].label} · {formatDate(item.createdAt)}
                    </p>
                    <span className="text-xs font-semibold capitalize text-muted-foreground">{item.status}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-foreground">{item.message}</p>
                  {item.messages.map((entry) => (
                    <div key={entry.id} className="rounded-md bg-muted/60 p-2 text-sm">
                      <p className="mb-1 text-xs font-semibold text-muted-foreground">
                        {entry.author === "admin" ? "Admin" : "You"} · {formatDate(entry.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap text-foreground">{entry.body}</p>
                    </div>
                  ))}
                  {item.adminNote ? (
                    <p className="rounded-md border border-sky-200 bg-sky-50 p-2 text-sm text-sky-900">
                      Admin note: {item.adminNote}
                    </p>
                  ) : null}
                  <textarea
                    className="min-h-16 w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm"
                    value={replyDrafts[item._id] ?? ""}
                    disabled={isActive}
                    maxLength={2000}
                    onChange={(event) => {
                      setReplyDrafts((current) => ({
                        ...current,
                        [item._id]: event.target.value,
                      }));
                    }}
                    placeholder="Add more details or answer the admin."
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      className="rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-accent disabled:opacity-50"
                      disabled={isActive}
                      onClick={() => void onDelete(item._id)}
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                      disabled={isActive || !(replyDrafts[item._id] ?? "").trim()}
                      onClick={() => void onReply(item._id)}
                    >
                      Reply
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        ) : null}

        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-1.5">
            <label
              className="block text-sm font-semibold text-foreground"
              htmlFor="feedback-category"
            >
              Feedback Type
            </label>
            <select
              id="feedback-category"
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
              value={draft.category}
              disabled={isSubmitting}
              onChange={(event) => {
                setDraft((prev) => ({
                  ...prev,
                  category: event.target.value as FeedbackCategory,
                }));
              }}
            >
              {FEEDBACK_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_COPY[category].label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              {selectedCategoryCopy.hint}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              className="block text-sm font-semibold text-foreground"
              htmlFor="feedback-message"
            >
              Details
            </label>
            <textarea
              id="feedback-message"
              className="min-h-36 w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              placeholder="Tell us what happened, what you expected, and what would help you most."
              value={draft.message}
              disabled={isSubmitting}
              onChange={(event) => {
                setDraft((prev) => ({
                  ...prev,
                  message: event.target.value,
                }));
              }}
              maxLength={2000}
              required
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Minimum {MIN_MESSAGE_LENGTH} characters</span>
              <span>{draft.message.length}/2000</span>
            </div>
          </div>

          <footer className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground transition hover:bg-accent"
              onClick={() => {
                onOpenChange(false);
              }}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-red-700 bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-70"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Sending...
                </>
              ) : (
                "Send Feedback"
              )}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
