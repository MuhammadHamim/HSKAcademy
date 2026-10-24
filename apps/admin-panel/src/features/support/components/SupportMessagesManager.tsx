import { useEffect, useMemo, useState } from "react";
import { MessageSquare, Search } from "lucide-react";
import { toast } from "sonner";
import {
  countUnreadSupportMessages,
  getLastSupportMessage,
  isSupportThreadUnreadForAdmin,
} from "@repo/utils";
import { AdminCard } from "@/components/admin/PageScaffold";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { SupportConversationPanel } from "./SupportConversationPanel";
import { SupportThreadListItem } from "./SupportThreadListItem";
import { useAdminSupportThreads } from "../hooks/useAdminSupportThreads";
import {
  markSupportThreadReadByAdmin,
  replyToSupportThreadAsAdmin,
  setSupportReplyEnabled,
} from "../services/firestore-admin-support.service";

export function SupportMessagesManager() {
  const { threads, loading, error } = useAdminSupportThreads();
  const [search, setSearch] = useState("");
  const [selectedThreadId, setSelectedThreadId] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [togglingReplies, setTogglingReplies] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 200);

  const filteredThreads = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    if (!query) {
      return threads;
    }

    return threads.filter((thread) => {
      const haystack = [
        thread.userName,
        thread.userEmail,
        ...thread.messages.map((message) => message.body),
      ]
        .join("\n")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [debouncedSearch, threads]);

  const selectedThread =
    threads.find((thread) => thread._id === selectedThreadId) ?? null;
  const unreadThreadCount = threads.filter(
    isSupportThreadUnreadForAdmin,
  ).length;

  useEffect(() => {
    if (threads.length === 0) {
      if (selectedThreadId) {
        setSelectedThreadId("");
      }
      return;
    }

    if (!threads.some((thread) => thread._id === selectedThreadId)) {
      setSelectedThreadId(threads[0]?._id ?? "");
    }
  }, [selectedThreadId, threads]);

  const selectedUnread = selectedThread
    ? countUnreadSupportMessages(
        selectedThread.messages,
        "learner",
        selectedThread.adminLastReadAt,
      )
    : 0;

  useEffect(() => {
    if (!selectedThread || selectedUnread <= 0) {
      return;
    }

    const markRead = () => {
      if (document.visibilityState !== "visible") {
        return;
      }

      const latestLearnerMessage = getLastSupportMessage(
        selectedThread.messages.filter(
          (message) => message.author === "learner",
        ),
      );

      void markSupportThreadReadByAdmin(
        selectedThread._id,
        latestLearnerMessage?.createdAt ?? new Date().toISOString(),
      ).catch(() => {
        // The unread counter clears on the next successful write.
      });
    };

    markRead();
    document.addEventListener("visibilitychange", markRead);

    return () => {
      document.removeEventListener("visibilitychange", markRead);
    };
  }, [selectedThread, selectedUnread]);

  async function handleSendReply(body: string): Promise<boolean> {
    if (!selectedThread) {
      return false;
    }

    try {
      setSendingReply(true);
      await replyToSupportThreadAsAdmin(selectedThread._id, body);
      return true;
    } catch (caughtError) {
      toast.error("Could not send reply", {
        description:
          caughtError instanceof Error
            ? caughtError.message
            : "Please try again.",
      });
      return false;
    } finally {
      setSendingReply(false);
    }
  }

  async function handleToggleReplies(enabled: boolean) {
    if (!selectedThread) {
      return;
    }

    try {
      setTogglingReplies(true);
      await setSupportReplyEnabled(selectedThread._id, enabled);
      toast.success(
        enabled ? "Learner replies enabled" : "Learner replies disabled",
        {
          description: enabled
            ? `${selectedThread.userName} can reply instantly.`
            : `${selectedThread.userName} can only read messages.`,
        },
      );
    } catch (caughtError) {
      toast.error("Could not update replies", {
        description:
          caughtError instanceof Error
            ? caughtError.message
            : "Please try again.",
      });
    } finally {
      setTogglingReplies(false);
    }
  }

  return (
    <div className="space-y-4">
      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Direct messages
            </h3>
            <p className="text-sm text-muted-foreground">
              Private support conversations started from Users &amp; Admins or
              Learner Activity. New learner replies appear here in realtime.
            </p>
          </div>
          <span className="admin-pill">
            {threads.length} conversation{threads.length === 1 ? "" : "s"}
            {unreadThreadCount > 0 ? (
              <span className="ml-2 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] text-white">
                {unreadThreadCount} new
              </span>
            ) : null}
          </span>
        </div>

        <div className="relative max-w-md">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            className="h-10 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search learner or message"
            aria-label="Search direct messages"
          />
        </div>
      </AdminCard>

      {error ? (
        <AdminCard>
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error.message}
          </p>
        </AdminCard>
      ) : null}

      {!error && loading && threads.length === 0 ? (
        <AdminCard>
          <p className="text-sm text-muted-foreground">
            Loading conversations...
          </p>
        </AdminCard>
      ) : null}

      {!error && !loading && threads.length === 0 ? (
        <AdminCard>
          <div className="rounded-md border border-dashed border-border px-4 py-8 text-center">
            <MessageSquare
              className="mx-auto text-muted-foreground/60"
              size={28}
              aria-hidden
            />
            <h4 className="mt-3 text-base font-bold text-foreground">
              No direct messages yet
            </h4>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              Open Users &amp; Admins or Learner Activity, then choose{" "}
              <strong>Send message</strong> on a learner row to start a private
              support conversation.
            </p>
          </div>
        </AdminCard>
      ) : null}

      {threads.length > 0 ? (
        <AdminCard className="overflow-hidden p-0">
          <div className="grid lg:grid-cols-[20rem_minmax(0,1fr)]">
            <aside className="custom-scrollbar max-h-[38rem] overflow-y-auto border-b border-border/60 lg:border-b-0 lg:border-r">
              {filteredThreads.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  No conversations match your search.
                </p>
              ) : (
                <ul>
                  {filteredThreads.map((thread) => (
                    <li key={thread._id}>
                      <SupportThreadListItem
                        thread={thread}
                        selected={thread._id === selectedThread?._id}
                        onSelect={() => setSelectedThreadId(thread._id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </aside>

            <div className="min-w-0">
              {selectedThread ? (
                <SupportConversationPanel
                  thread={selectedThread}
                  sending={sendingReply}
                  togglingReplies={togglingReplies}
                  onToggleReplies={(enabled) => {
                    void handleToggleReplies(enabled);
                  }}
                  onSendReply={handleSendReply}
                />
              ) : (
                <div className="grid min-h-[32rem] place-items-center p-6 text-center text-sm text-muted-foreground">
                  Select a conversation to view messages.
                </div>
              )}
            </div>
          </div>
        </AdminCard>
      ) : null}
    </div>
  );
}
