import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackStatus,
  type ILearnerFeedback,
} from "@repo/types";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import {
  fetchAdminFeedbackFromFirestore,
  updateFeedbackStatusInFirestore,
} from "@/features/feedback/services/firestore-admin-feedback.service";

type FeedbackManagerProps = {
  accessToken: string;
};

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  feature: "Feature Request",
  bug: "Bug Report",
  suggestion: "Suggestion",
  gratitude: "Gratitude / Thanks",
  other: "Other",
};

const STATUS_STYLES: Record<FeedbackStatus, string> = {
  new: "border-amber-200 bg-amber-50 text-amber-800",
  reviewed: "border-sky-200 bg-sky-50 text-sky-800",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function FeedbackManager({
  accessToken: _accessToken,
}: FeedbackManagerProps) {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"" | FeedbackCategory>(
    "",
  );
  const [statusFilter, setStatusFilter] = useState<"" | FeedbackStatus>("");
  const [updatingFeedbackId, setUpdatingFeedbackId] = useState("");

  const queryParams = useMemo(
    () => ({
      search: search.trim() || undefined,
      category: categoryFilter || undefined,
      status: statusFilter || undefined,
      sort: "-createdAt",
      page: 1,
      limit: 100,
    }),
    [categoryFilter, search, statusFilter],
  );

  const feedbackQuery = useQuery({
    queryKey: ["admin", "feedback", "firestore", queryParams],
    queryFn: () => fetchAdminFeedbackFromFirestore(queryParams),
  });

  const feedbackItems = feedbackQuery.data?.data ?? [];

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: ["admin", "feedback", "firestore"],
    });
  }

  async function onStatusChange(
    item: ILearnerFeedback,
    status: FeedbackStatus,
  ) {
    if (item.status === status) {
      return;
    }

    try {
      setUpdatingFeedbackId(item._id);

      await updateFeedbackStatusInFirestore(item._id, {
        status,
      });

      toast.success("Feedback updated", {
        description: `Status moved to ${status}.`,
      });
      await refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not update feedback status.";

      toast.error("Update failed", {
        description: message,
      });
    } finally {
      setUpdatingFeedbackId("");
    }
  }

  return (
    <PageScaffold
      title="Learner Feedback"
      description="Review bug reports, feature requests, suggestions, and appreciation from learners."
      actions={
        <span className="admin-pill">
          {feedbackQuery.data?.meta?.total ?? feedbackItems.length} feedback
        </span>
      }
    >
      <AdminCard className="space-y-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_220px]">
          <div>
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Search
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by message, learner name, email, or page"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Category
            </label>
            <select
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value as "" | FeedbackCategory);
              }}
            >
              <option value="">All categories</option>
              {FEEDBACK_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Status
            </label>
            <select
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as "" | FeedbackStatus);
              }}
            >
              <option value="">All statuses</option>
              {FEEDBACK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        </div>
      </AdminCard>

      <AdminCard className="space-y-3">
        {feedbackQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading feedback...</p>
        ) : null}

        {feedbackQuery.isError ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Could not load learner feedback. Please refresh.
          </p>
        ) : null}

        {!feedbackQuery.isLoading &&
        !feedbackQuery.isError &&
        feedbackItems.length === 0 ? (
          <p className="rounded-md border border-border/50 bg-card/60 px-3 py-3 text-sm text-muted-foreground">
            No feedback found for the selected filters.
          </p>
        ) : null}

        {feedbackItems.map((item) => {
          const isUpdating = updatingFeedbackId === item._id;

          return (
            <article key={item._id} className="admin-subtle-card space-y-3">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-md border border-border bg-background px-2 py-0.5 text-xs font-semibold text-foreground">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    <span
                      className={[
                        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold capitalize",
                        STATUS_STYLES[item.status],
                      ].join(" ")}
                    >
                      {item.status}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(item.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-foreground">
                    {item.userName} ({item.userEmail})
                  </p>

                  {item.sourcePath ? (
                    <p className="text-xs text-muted-foreground">
                      Source: {item.sourcePath}
                    </p>
                  ) : null}
                </div>

                <div className="w-full max-w-55">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Status
                  </label>
                  <select
                    className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm capitalize"
                    value={item.status}
                    disabled={isUpdating}
                    onChange={(event) => {
                      void onStatusChange(
                        item,
                        event.target.value as FeedbackStatus,
                      );
                    }}
                  >
                    {FEEDBACK_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="whitespace-pre-wrap rounded-md border border-border/60 bg-background/80 p-3 text-sm leading-relaxed text-foreground">
                {item.message}
              </p>

              {item.adminNote ? (
                <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
                  <span className="font-semibold">Admin note:</span>{" "}
                  {item.adminNote}
                </div>
              ) : null}
            </article>
          );
        })}
      </AdminCard>
    </PageScaffold>
  );
}
