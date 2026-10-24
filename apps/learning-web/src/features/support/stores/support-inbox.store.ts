import { create } from "zustand";
import type { ISupportThread } from "@repo/types";
import { countUnreadSupportMessages } from "@repo/utils";

type SupportInboxState = {
  learnerId: string;
  thread: ISupportThread | null;
  loading: boolean;
  error: Error | null;
  unreadCount: number;
  replyEnabled: boolean;
  beginLearnerSession: (learnerId: string) => void;
  applyThread: (thread: ISupportThread | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: Error | null) => void;
  reset: () => void;
};

const EMPTY_STATE = {
  learnerId: "",
  thread: null,
  loading: false,
  error: null,
  unreadCount: 0,
  replyEnabled: false,
} satisfies Pick<
  SupportInboxState,
  "learnerId" | "thread" | "loading" | "error" | "unreadCount" | "replyEnabled"
>;

export const useSupportInboxStore = create<SupportInboxState>((set, get) => ({
  ...EMPTY_STATE,
  beginLearnerSession: (learnerId) => {
    const normalized = learnerId.trim();
    if (get().learnerId === normalized) {
      return;
    }

    set({
      ...EMPTY_STATE,
      learnerId: normalized,
      loading: Boolean(normalized),
    });
  },
  applyThread: (thread) => {
    set({
      thread,
      loading: false,
      error: null,
      replyEnabled: thread?.replyEnabled === true,
      unreadCount: thread
        ? countUnreadSupportMessages(
            thread.messages,
            "admin",
            thread.learnerLastReadAt,
          )
        : 0,
    });
  },
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error, loading: false }),
  reset: () => set({ ...EMPTY_STATE }),
}));
