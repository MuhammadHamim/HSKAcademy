import type { ButtonHTMLAttributes } from "react";

type DestructiveActionButtonProps = {
  label?: string;
  pendingLabel?: string;
  isPending?: boolean;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">;

export function DestructiveActionButton({
  label = "Delete",
  pendingLabel = "Deleting...",
  isPending = false,
  className,
  disabled,
  type = "button",
  ...buttonProps
}: DestructiveActionButtonProps) {
  return (
    <button
      {...buttonProps}
      type={type}
      disabled={disabled || isPending}
      className={[
        "admin-button border-destructive/30 text-destructive hover:bg-destructive/10",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {isPending ? pendingLabel : label}
    </button>
  );
}
