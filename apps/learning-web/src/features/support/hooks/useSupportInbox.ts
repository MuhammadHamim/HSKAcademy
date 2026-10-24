import { useCallback, useEffect } from "react";
import type { IUser } from "@repo/types";
import { countUnreadSupportMessages, getLastSupportMessage } from "@repo/utils";
import {
  markLearnerSupportMessagesRead,
  replyToSupportThread,
  subscribeToLearnerSupportThread,
} from "../services/firestore-support.service";
import { useSupportInboxStore } from "../stores/support-inbox.store";

export function useSupportInboxSync(learnerId: string): void {
  const beginLearnerSession = useSupportInboxStore(
    (state) => state.beginLearnerSession,
  );
  const applyThread = useSupportInboxStore((state) => state.applyThread);
  const setLoading = useSupportInboxStore((state) => state.setLoading);
  const setError = useSupportInboxStore((state) => state.setError);

  useEffect(() => {
    beginLearnerSession(learnerId);

    if (!learnerId.trim()) {
      return;
    }

    setLoading(true);

    return subscribeToLearnerSupportThread({
      learnerId,
      onThread: applyThread,
      onError: setError,
    });
  }, [applyThread, beginLearnerSession, learnerId, setError, setLoading]);
}

export function useSupportInboxActions() {
  const thread = useSupportInboxStore((state) => state.thread);

  const markRead = useCallback(async () => {
    if (!thread) {
      return;
    }

    const unread = countUnreadSupportMessages(
      thread.messages,
      "admin",
      thread.learnerLastReadAt,
    );

    if (unread === 0) {
      return;
    }

    const latestAdminMessage = getLastSupportMessage(
      thread.messages.filter((message) => message.author === "admin"),
    );

    await markLearnerSupportMessagesRead(
      thread._id,
      latestAdminMessage?.createdAt ?? new Date().toISOString(),
    );
  }, [thread]);

  const sendReply = useCallback(
    async (body: string, learner: IUser) => {
      if (!thread) {
        throw new Error("The support conversation is not ready yet.");
      }

      if (!thread.replyEnabled) {
        throw new Error(
          "Support has turned off replies for this conversation.",
        );
      }

      await replyToSupportThread(thread._id, body, learner);
    },
    [thread],
  );

  return { markRead, sendReply };
}
