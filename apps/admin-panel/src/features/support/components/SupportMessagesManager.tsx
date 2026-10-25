import { useEffect, useMemo, useState } from "react";
import { MessageSquare } from "lucide-react";
import { toast } from "sonner";
import type { ISupportMessage } from "@repo/types";
import type { AdminActivitySummary } from "@repo/types";
import { useAdminListQuery } from "@repo/queries";
import {
  countUnreadSupportMessages,
  getLastSupportMessage,
  isSupportThreadUnreadForAdmin,
} from "@repo/utils";
import { AdminCard } from "@/components/admin/PageScaffold";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { SupportConversationPanel } from "./SupportConversationPanel";
import { SupportMessagesToolbar } from "./SupportMessagesToolbar";
import { SupportThreadListItem } from "./SupportThreadListItem";
import { useAdminSupportThreads } from "../hooks/useAdminSupportThreads";
import { useAdminAuthStore } from "@/stores/auth-store";
import {
  deleteSupportConversation,
  deleteSupportMessage,
  markSupportThreadReadByAdmin,
  replyToSupportThreadAsAdmin,
  setSupportReplyEnabled,
} from "../services/firestore-admin-support.service";

export function SupportMessagesManager() {
  const { threads, loading, error } = useAdminSupportThreads();
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  const [search, setSearch] = useState("");
  const [selectedThreadId, setSelectedThreadId] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [togglingReplies, setTogglingReplies] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [deletingConversation, setDeletingConversation] = useState(false);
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
  const learnerActivityQuery = useAdminListQuery<AdminActivitySummary[]>(
    "activity",
    accessToken,
    selectedThread ? { page: 1, limit: 100, search: selectedThread.user } : undefined,
    { enabled: Boolean(accessToken && selectedThread?.user), staleTime: 15_000 },
  );
  const learnerActivity = learnerActivityQuery.data?.data?.find(
    (activity) => activity.userId === selectedThread?.user,
  ) ?? null;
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

  async function handleDeleteMessage(message: ISupportMessage) {
    if (!selectedThread || deletingMessageId) {
      return;
    }

    const confirmed = window.confirm(
      `Delete this message for both you and ${selectedThread.userName}? This cannot be undone.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingMessageId(message.id);
      await deleteSupportMessage(selectedThread._id, message.id);
      toast.success("Message deleted");
    } catch (caughtError) {
      toast.error("Could not delete message", {
        description:
          caughtError instanceof Error
            ? caughtError.message
            : "Please try again.",
      });
    } finally {
      setDeletingMessageId("");
    }
  }

  async function handleDeleteConversation() {
    if (!selectedThread || deletingConversation) {
      return;
    }

    const confirmed = window.confirm(
      `Delete the entire conversation with ${selectedThread.userName}? All messages will be removed for both sides. This cannot be undone.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingConversation(true);
      const fallbackThread = threads.find(
        (thread) => thread._id !== selectedThread._id,
      );
      await deleteSupportConversation(selectedThread._id);
      setSelectedThreadId(fallbackThread?._id ?? "");
      toast.success("Conversation deleted");
    } catch (caughtError) {
      toast.error("Could not delete conversation", {
        description:
          caughtError instanceof Error
            ? caughtError.message
            : "Please try again.",
      });
    } finally {
      setDeletingConversation(false);
    }
  }

  return (
    <div className="space-y-4">
      <SupportMessagesToolbar
        conversationCount={threads.length}
        unreadThreadCount={unreadThreadCount}
        search={search}
        onSearchChange={setSearch}
      />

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
            <aside className="custom-scrollbar max-h-[20rem] overflow-y-auto border-b border-border/60 lg:max-h-[38rem] lg:border-b-0 lg:border-r">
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
                  learnerActivity={learnerActivity}
                  checkingLearnerActivity={learnerActivityQuery.isLoading}
                  sending={sendingReply}
                  togglingReplies={togglingReplies}
                  deletingMessageId={deletingMessageId}
                  deletingConversation={deletingConversation}
                  onToggleReplies={(enabled) => {
                    void handleToggleReplies(enabled);
                  }}
                  onSendReply={handleSendReply}
                  onDeleteMessage={(message) => {
                    void handleDeleteMessage(message);
                  }}
                  onDeleteConversation={() => {
                    void handleDeleteConversation();
                  }}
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
