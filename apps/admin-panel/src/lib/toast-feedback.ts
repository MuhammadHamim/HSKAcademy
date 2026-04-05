import { toast } from "sonner";

type StatusToastOptions = {
  infoTitle: string;
  errorTitle?: string;
  skipInfoPattern?: RegExp;
};

const ERROR_STATUS_PATTERN =
  /(error|failed|invalid|missing|unable|cannot|not found|blocked|required|duplicate)/i;

export function toastStatusUpdate(
  message: string,
  options: StatusToastOptions,
) {
  const trimmedMessage = message.trim();
  if (!trimmedMessage) {
    return;
  }

  if (options.skipInfoPattern?.test(trimmedMessage)) {
    return;
  }

  if (ERROR_STATUS_PATTERN.test(trimmedMessage)) {
    toast.error(options.errorTitle ?? `${options.infoTitle} failed`, {
      description: trimmedMessage,
    });
    return;
  }

  toast.info(options.infoTitle, {
    description: trimmedMessage,
  });
}

type ProgressToastOptions = {
  id: string;
  loadingTitle: string;
};

const PROGRESS_TOAST_STYLE = {
  background: "#0f172a",
  color: "#f8fafc",
  border: "1px solid #334155",
};

const PROGRESS_DESCRIPTION_CLASS = "text-slate-200";

export function createProgressToast({ id, loadingTitle }: ProgressToastOptions) {
  return {
    update: (description: string) => {
      toast.loading(loadingTitle, {
        id,
        description,
        duration: Infinity,
        style: PROGRESS_TOAST_STYLE,
        descriptionClassName: PROGRESS_DESCRIPTION_CLASS,
      });
    },
    success: (title: string, description: string) => {
      toast.success(title, {
        id,
        description,
      });
    },
    error: (title: string, description: string) => {
      toast.error(title, {
        id,
        description,
      });
    },
  };
}
