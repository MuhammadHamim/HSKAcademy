import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  Circle,
  Clock3,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { useAdminListQuery, useAdminUserActivityQuery } from "@repo/queries";
import type { AdminActivitySummary, AdminActivitySession } from "@repo/types";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import {
  SendMessageDialog,
  type SupportMessageRecipient,
} from "@/features/support/components/SendMessageDialog";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

type ManagerActivity = {
  id: string;
  actorName: string;
  actorEmail: string;
  action: string;
  resource: string;
  resourceId?: string;
  createdAt?: { toDate?: () => Date };
};

type ActivityManagerProps = { accessToken: string };

function formatDate(value?: string): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${remainder}s`;
  if (minutes > 0) return `${minutes}m ${remainder}s`;
  return `${remainder}s`;
}

function sessionLabel(session: AdminActivitySession): string {
  const first = session.segments[0];
  const context = first?.lessonTitle || first?.sectionLabel;
  return context || "General visit";
}

function currentContextLabel(
  context: AdminActivitySummary["currentContext"],
): string {
  if (!context) return "No current page";
  const parts = [
    context.courseSlug || context.courseId,
    context.lessonOrder && `Lesson ${context.lessonOrder}`,
    context.sectionLabel || context.section,
  ].filter(Boolean);
  return parts.length > 0
    ? parts.join(" / ")
    : context.routePath || "General visit";
}

function clientLabel(
  context?: AdminActivitySummary["currentContext"],
): string | null {
  if (!context) return null;
  const device = {
    mobile: "Mobile",
    tablet: "Tablet",
    desktop: "Desktop",
    unknown: "Unknown device",
  }[context.deviceCategory ?? "unknown"];
  const client =
    context.clientType === "app"
      ? "Installed app"
      : context.clientType === "browser"
        ? "Browser"
        : "Client not recorded";
  return `${device} · ${client}`;
}

export function ActivityManager({ accessToken }: ActivityManagerProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [messageRecipient, setMessageRecipient] =
    useState<SupportMessageRecipient | null>(null);
  const [managerActivity, setManagerActivity] = useState<ManagerActivity[]>([]);
  useEffect(() => {
    const activityQuery = query(
      collection(firestoreDb, "managerActivity"),
      orderBy("createdAt", "desc"),
      limit(100),
    );
    return onSnapshot(activityQuery, (snapshot) => {
      setManagerActivity(
        snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<ManagerActivity, "id">),
        })),
      );
    });
  }, []);
  const params = useMemo(
    () => ({
      page,
      limit: 25,
      search: search.trim() || undefined,
      from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
      to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
    }),
    [from, page, search, to],
  );
  const activityQuery = useAdminListQuery<AdminActivitySummary[]>(
    "activity",
    accessToken,
    params,
    { enabled: Boolean(accessToken), staleTime: 15_000 },
  );
  const detailQuery = useAdminUserActivityQuery(selectedUserId, accessToken);
  const summaries = activityQuery.data?.data ?? [];
  const meta = activityQuery.data?.meta;

  return (
    <PageScaffold
      title="Learner Activity"
      description="Review the rolling three-day visits, lesson sections, and study time recorded for authenticated learners."
      actions={
        <button
          type="button"
          className="admin-button"
          onClick={() => void activityQuery.refetch()}
          disabled={activityQuery.isFetching}
          title="Refresh activity"
        >
          <RefreshCw
            size={14}
            className={activityQuery.isFetching ? "animate-spin" : ""}
          />
          Refresh
        </button>
      }
    >
      <AdminCard className="space-y-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_180px]">
          <label className="grid gap-1 text-sm font-semibold">
            Search learner
            <input
              className="h-10 rounded-md border border-border bg-background px-3 font-normal"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Name, email, or user ID"
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            From
            <input
              type="date"
              className="h-10 rounded-md border border-border bg-background px-3 font-normal"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            To
            <input
              type="date"
              className="h-10 rounded-md border border-border bg-background px-3 font-normal"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Lifetime totals are permanent. Detailed visits are retained for 30
          days to keep the database compact.
        </p>
      </AdminCard>

      <AdminCard className="overflow-hidden p-0">
        {activityQuery.isError ? (
          <div className="p-4 text-sm text-destructive">
            Unable to load learner activity.
          </div>
        ) : summaries.length === 0 && !activityQuery.isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No activity found.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {summaries.map((summary) => {
              const isSelected = selectedUserId === summary.userId;
              return (
                <div key={summary.userId}>
                  <div className="flex items-stretch">
                    <button
                      type="button"
                      className="grid min-w-0 flex-1 gap-3 px-4 py-4 text-left transition hover:bg-muted/30 lg:grid-cols-[minmax(0,1.5fr)_180px_180px_220px] lg:items-center"
                      onClick={() =>
                        setSelectedUserId(isSelected ? "" : summary.userId)
                      }
                    >
                      <span className="min-w-0">
                        <strong className="flex items-center gap-2 truncate text-sm font-bold">
                          <Circle
                            size={10}
                            fill="currentColor"
                            className={
                              summary.isActive
                                ? "text-green-500"
                                : "text-muted-foreground/40"
                            }
                            aria-label={
                              summary.isActive ? "Active now" : "Not active"
                            }
                          />
                          {summary.userName}
                        </strong>
                        <span className="block truncate text-xs text-muted-foreground">
                          {summary.userEmail}
                        </span>
                        {clientLabel(summary.currentContext) ? (
                          <span className="mt-1 inline-flex rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                            {clientLabel(summary.currentContext)}
                          </span>
                        ) : null}
                        <span className="block truncate text-xs text-muted-foreground">
                          {currentContextLabel(summary.currentContext)}
                        </span>
                      </span>
                      <span className="text-sm">
                        <Clock3 className="mr-1 inline" size={14} />
                        {formatDuration(summary.totalSeconds)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {summary.sessionCount} visit
                        {summary.sessionCount === 1 ? "" : "s"}
                      </span>
                      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          Last visit: {formatDate(summary.lastActivityAt)}
                        </span>
                        <ChevronDown
                          size={16}
                          className={isSelected ? "rotate-180" : ""}
                        />
                      </span>
                    </button>
                    <div className="flex items-center px-2">
                      <button
                        type="button"
                        className="admin-button justify-center gap-1.5 whitespace-nowrap"
                        onClick={() =>
                          setMessageRecipient({
                            _id: summary.userId,
                            name: summary.userName,
                            email: summary.userEmail,
                          })
                        }
                        title={`Send message to ${summary.userName}`}
                      >
                        <MessageSquare size={14} aria-hidden />
                        <span className="hidden xl:inline">Send message</span>
                      </button>
                    </div>
                  </div>
                  {isSelected ? (
                    <ActivityDetails
                      sessions={detailQuery.data ?? []}
                      loading={detailQuery.isLoading}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
        {meta && meta.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-border p-4 text-sm">
            <span className="text-muted-foreground">
              Page {meta.page} of {meta.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                className="admin-button"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </button>
              <button
                className="admin-button"
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </AdminCard>

      <AdminCard className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Manager activity</h2>
          <p className="text-sm text-muted-foreground">
            Content changes made by approved managers.
          </p>
        </div>
        {managerActivity.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No manager changes recorded.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {managerActivity.map((item) => (
              <div
                key={item.id}
                className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_auto]"
              >
                <div>
                  <strong>{item.actorName}</strong> ({item.actorEmail}){" "}
                  {item.action}d {item.resource}
                  {item.resourceId ? ` ${item.resourceId}` : ""}
                </div>
                <span className="text-xs text-muted-foreground">
                  {item.createdAt?.toDate?.().toLocaleString() ?? "Pending"}
                </span>
              </div>
            ))}
          </div>
        )}
      </AdminCard>

      <SendMessageDialog
        recipient={messageRecipient}
        onClose={() => setMessageRecipient(null)}
      />
    </PageScaffold>
  );
}

function ActivityDetails({
  sessions,
  loading,
}: {
  sessions: AdminActivitySession[];
  loading: boolean;
}) {
  if (loading)
    return (
      <div className="bg-muted/20 px-4 py-4 text-sm text-muted-foreground">
        Loading visit details...
      </div>
    );
  return (
    <div className="space-y-3 bg-muted/20 px-4 py-4">
      {sessions.map((session) => (
        <div key={session.sessionId} className="admin-subtle-card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {formatDate(session.startedAt)} to{" "}
              {formatDate(session.endedAt ?? session.lastActivityAt)}
            </span>
            <span className="rounded-full border border-border px-2 py-0.5">
              {clientLabel({
                ...session.segments[0],
                ...session.currentContext,
              })}
            </span>
            <strong className="text-foreground">
              {formatDuration(session.durationSeconds)}
            </strong>
          </div>
          <div className="space-y-1">
            {session.segments.map((segment, index) => (
              <div
                key={`${session.sessionId}-${index}`}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {segment.routePath ||
                    [segment.lessonTitle, segment.sectionLabel]
                      .filter(Boolean)
                      .join(" / ") ||
                    "General visit"}
                </span>
                <span className="text-muted-foreground">
                  {formatDuration(segment.durationSeconds)} ·{" "}
                  {formatDate(segment.startedAt)}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {sessionLabel(session)}
          </p>
        </div>
      ))}
    </div>
  );
}
