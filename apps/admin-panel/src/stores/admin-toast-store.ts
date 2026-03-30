import { create } from "zustand";
import { toast as sonnerToast } from "sonner";

export type AdminToastVariant = "success" | "error" | "info";

export type AdminToast = {
  id: string;
  title: string;
  description?: string;
  variant: AdminToastVariant;
  durationMs: number;
};

type CreateToastInput = {
  title: string;
  description?: string;
  variant?: AdminToastVariant;
  durationMs?: number;
};

type AdminToastStore = {
  toasts: AdminToast[];
  pushToast: (input: CreateToastInput) => string;
  dismissToast: (toastId: string) => void;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
};

const DEFAULT_TOAST_DURATION_MS = 4200;
const MAX_TOASTS = 4;

function createToastId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const useAdminToastStore = create<AdminToastStore>((set, get) => ({
  toasts: [],
  pushToast: (input) => {
    const toastId = createToastId();
    const toast: AdminToast = {
      id: toastId,
      title: input.title,
      description: input.description,
      variant: input.variant ?? "info",
      durationMs: input.durationMs ?? DEFAULT_TOAST_DURATION_MS,
    };

    set((state) => ({
      toasts: [toast, ...state.toasts].slice(0, MAX_TOASTS),
    }));

    if (toast.variant === "success") {
      sonnerToast.success(toast.title, {
        id: toast.id,
        description: toast.description,
        duration: toast.durationMs,
      });
    } else if (toast.variant === "error") {
      sonnerToast.error(toast.title, {
        id: toast.id,
        description: toast.description,
        duration: toast.durationMs,
      });
    } else {
      sonnerToast.info(toast.title, {
        id: toast.id,
        description: toast.description,
        duration: toast.durationMs,
      });
    }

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
  info: (title, description) => {
    return get().pushToast({
      title,
      description,
      variant: "info",
    });
  },
}));
