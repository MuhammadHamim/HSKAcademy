import { create } from "zustand";
import type { ILearnerFeedback } from "@repo/types";

type LearnerFeedbackState = {
  learnerId: string;
  items: ILearnerFeedback[];
  loading: boolean;
  error: Error | null;
  beginSession: (learnerId: string) => void;
  applyItems: (items: ILearnerFeedback[]) => void;
  setError: (error: Error) => void;
  reset: () => void;
};

const EMPTY_STATE = {
  learnerId: "",
  items: [] as ILearnerFeedback[],
  loading: true,
  error: null,
} satisfies Pick<
  LearnerFeedbackState,
  "learnerId" | "items" | "loading" | "error"
>;

export const useLearnerFeedbackStore = create<LearnerFeedbackState>(
  (set, get) => ({
    ...EMPTY_STATE,
    beginSession: (learnerId) => {
      const normalized = learnerId.trim();

      if (get().learnerId === normalized) {
        if (!normalized && get().loading) {
          set({ loading: false });
        }
        return;
      }

      set({
        ...EMPTY_STATE,
        learnerId: normalized,
        loading: Boolean(normalized),
      });
    },
    applyItems: (items) => {
      set({ items, loading: false, error: null });
    },
    setError: (error) => {
      set({ error, loading: false });
    },
    reset: () => {
      set({ ...EMPTY_STATE, loading: false });
    },
  }),
);
