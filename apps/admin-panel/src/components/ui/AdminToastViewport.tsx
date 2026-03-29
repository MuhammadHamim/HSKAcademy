import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useAdminToastStore, type AdminToast } from "@/stores/admin-toast-store";

function resolveToastStyles(variant: AdminToast["variant"]) {
  if (variant === "success") {
    return {
      wrapper: "border-emerald-300 bg-emerald-50 text-emerald-900",
      icon: "text-emerald-600",
    };
  }

  if (variant === "error") {
    return {
      wrapper: "border-rose-300 bg-rose-50 text-rose-900",
      icon: "text-rose-600",
    };
  }

  return {
    wrapper: "border-sky-300 bg-sky-50 text-sky-900",
    icon: "text-sky-600",
  };
}

function ToastIcon({ variant }: { variant: AdminToast["variant"] }) {
  if (variant === "success") return <CheckCircle2 size={16} aria-hidden />;
  if (variant === "error") return <AlertCircle size={16} aria-hidden />;
  return <Info size={16} aria-hidden />;
}

export function AdminToastViewport() {
  const toasts = useAdminToastStore((state) => state.toasts);
  const dismissToast = useAdminToastStore((state) => state.dismissToast);

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-120 grid w-[min(92vw,22rem)] gap-2">
      {toasts.map((toast) => {
        const styles = resolveToastStyles(toast.variant);

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-md border px-3 py-2 shadow-md ${styles.wrapper}`}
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
