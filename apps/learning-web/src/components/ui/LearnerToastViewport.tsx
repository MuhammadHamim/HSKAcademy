import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Sparkles,
  X,
} from "lucide-react";
import {
  useLearnerToastStore,
  type LearnerToast,
} from "@/stores/learner-toast-store";

function resolveToastStyles(variant: LearnerToast["variant"]) {
  if (variant === "success") {
    return {
      wrapper: "border-emerald-300 bg-emerald-50/95 text-emerald-900",
      icon: "text-emerald-600",
    };
  }

  if (variant === "error") {
    return {
      wrapper: "border-rose-300 bg-rose-50/95 text-rose-900",
      icon: "text-rose-600",
    };
  }

  if (variant === "warning") {
    return {
      wrapper: "border-amber-300 bg-amber-50/95 text-amber-900",
      icon: "text-amber-600",
    };
  }

  return {
    wrapper: "border-sky-300 bg-sky-50/95 text-sky-900",
    icon: "text-sky-600",
  };
}

function ToastIcon({ variant }: { variant: LearnerToast["variant"] }) {
  if (variant === "success") return <CheckCircle2 size={16} aria-hidden />;
  if (variant === "error") return <AlertTriangle size={16} aria-hidden />;
  if (variant === "warning") return <Sparkles size={16} aria-hidden />;
  return <Info size={16} aria-hidden />;
}

export function LearnerToastViewport() {
  const toasts = useLearnerToastStore((state) => state.toasts);
  const dismissToast = useLearnerToastStore((state) => state.dismissToast);

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[120] grid w-[min(92vw,22rem)] gap-2">
      {toasts.map((toast) => {
        const styles = resolveToastStyles(toast.variant);

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-md border px-3 py-2 shadow-md animate-page-enter ${styles.wrapper}`}
            role="status"
            aria-live="polite"
          >
            <div className="grid grid-cols-[auto_1fr_auto] items-start gap-2">
              <span className={`mt-0.5 ${styles.icon}`}>
                <ToastIcon variant={toast.variant} />
              </span>

              <div className="space-y-0.5">
                <p className="text-sm font-semibold">{toast.title}</p>
                {toast.description ? (
                  <p className="text-xs opacity-90">{toast.description}</p>
                ) : null}
              </div>

              <button
                type="button"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-current/20 bg-white/60 text-current transition hover:bg-white"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
