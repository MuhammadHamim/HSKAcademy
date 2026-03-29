import { create } from "zustand";

export type LearnerToastVariant = "success" | "error" | "warning" | "info";

export type LearnerToast = {
  id: string;
  title: string;
  description?: string;
  variant: LearnerToastVariant;
  durationMs: number;
};

type CreateToastInput = {
  title: string;
  description?: string;
  variant?: LearnerToastVariant;
  durationMs?: number;
};

type LearnerToastStore = {
  toasts: LearnerToast[];
  pushToast: (input: CreateToastInput) => string;
  dismissToast: (toastId: string) => void;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
};

const DEFAULT_TOAST_DURATION_MS = 3600;
const MAX_TOASTS = 4;

function createToastId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const useLearnerToastStore = create<LearnerToastStore>((set, get) => ({
  toasts: [],
  pushToast: (input) => {
    const toastId = createToastId();
    const toast: LearnerToast = {
      id: toastId,
      title: input.title,
      description: input.description,
      variant: input.variant ?? "info",
      durationMs: input.durationMs ?? DEFAULT_TOAST_DURATION_MS,
    };

    set((state) => ({
      toasts: [toast, ...state.toasts].slice(0, MAX_TOASTS),
    }));

    if (toast.durationMs > 0) {
      setTimeout(() => {
        get().dismissToast(toastId);
      }, toast.durationMs);
    }

    return toastId;
  },
  dismissToast: (toastId) => {
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== toastId),
    }));
  },
  success: (title, description) => {
    return get().pushToast({
      title,
      description,
      variant: "success",
    });
  },
  error: (title, description) => {
    return get().pushToast({
      title,
      description,
      variant: "error",
    });
  },
  warning: (title, description) => {
    return get().pushToast({
      title,
      description,
      variant: "warning",
    });
  },
  info: (title, description) => {
    return get().pushToast({
      title,
      description,
      variant: "info",
    });
  },
}));
