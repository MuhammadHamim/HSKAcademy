import { create } from "zustand";
import { toast } from "sonner";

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

function dispatchToast(input: CreateToastInput): string {
  const title = input.title.trim() || "Notification";
  const description = input.description?.trim();
  const variant = input.variant ?? "info";

  const options: {
    description?: string;
    duration?: number;
  } = {};

  if (description) {
    options.description = description;
  }

  if (typeof input.durationMs === "number") {
    options.duration = input.durationMs > 0 ? input.durationMs : Infinity;
  } else {
    options.duration = DEFAULT_TOAST_DURATION_MS;
  }

  if (variant === "success") {
    return String(toast.success(title, options));
  }

  if (variant === "error") {
    return String(toast.error(title, options));
  }

  if (variant === "warning") {
    return String(toast.warning(title, options));
  }

  return String(toast.info(title, options));
}

export const useLearnerToastStore = create<LearnerToastStore>(() => ({
  toasts: [],
  pushToast: (input) => dispatchToast(input),
  dismissToast: (toastId) => {
    toast.dismiss(toastId);
  },
  success: (title, description) => {
    return dispatchToast({
      title,
      description,
      variant: "success",
    });
  },
  error: (title, description) => {
    return dispatchToast({
      title,
      description,
      variant: "error",
    });
  },
  warning: (title, description) => {
    return dispatchToast({
      title,
      description,
      variant: "warning",
    });
  },
  info: (title, description) => {
    return dispatchToast({
      title,
      description,
      variant: "info",
    });
  },
}));
