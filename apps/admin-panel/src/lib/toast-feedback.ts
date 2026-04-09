import { toast } from "sonner";

export type CrudToastAction = "create" | "update" | "delete";

type StatusToastOptions = {
  infoTitle: string;
  errorTitle?: string;
  skipInfoPattern?: RegExp;
};

const ERROR_STATUS_PATTERN =
  /(error|failed|invalid|missing|unable|cannot|not found|blocked|required|duplicate)/i;

const CRUD_TOAST_CLASSNAME_BY_ACTION: Record<CrudToastAction, string> = {
  create: "admin-sonner-action-create",
  update: "admin-sonner-action-update",
  delete: "admin-sonner-action-delete",
};

type ToastDescriptionInput<T> = string | ((payload: T) => string | undefined);

type CrudActionToastOptions<T> = {
  action: CrudToastAction;
  loadingTitle: string;
  loadingDescription?: string;
  successTitle: string;
  successDescription?: ToastDescriptionInput<T>;
  errorTitle: string;
  errorDescription?: ToastDescriptionInput<unknown>;
};

function resolveToastDescription<T>(
  input: ToastDescriptionInput<T> | undefined,
  payload: T,
): string | undefined {
  if (typeof input === "function") {
    return input(payload);
  }

  return input;
}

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

export async function runCrudActionToast<T>(
  operation: Promise<T> | (() => Promise<T>),
  options: CrudActionToastOptions<T>,
): Promise<T> {
  const className = CRUD_TOAST_CLASSNAME_BY_ACTION[options.action];
  const toastId = toast.loading(options.loadingTitle, {
    description: options.loadingDescription,
    className,
    duration: Infinity,
  });

  try {
    const result = await (typeof operation === "function"
      ? operation()
      : operation);

    toast.success(options.successTitle, {
      id: toastId,
      description: resolveToastDescription(options.successDescription, result),
      className,
    });

    return result;
  } catch (error) {
    toast.error(options.errorTitle, {
      id: toastId,
      description: resolveToastDescription(options.errorDescription, error),
      className,
    });

    throw error;
  }
}

type ProgressToastOptions = {
  id: string;
  loadingTitle: string;
};

export function createProgressToast({
  id,
  loadingTitle,
}: ProgressToastOptions) {
  return {
    update: (description: string) => {
      toast.loading(loadingTitle, {
        id,
        description,
        duration: Infinity,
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
