import { cn } from "@repo/utils";
import type { FC } from "react";

type ResetButtonProps = {
  onReset: () => void;
  resetLabel?: string;
  disabled?: boolean;
  className?: string;
};

export const ResetButton: FC<ResetButtonProps> = ({
  onReset,
  resetLabel = "Reset",
  disabled = false,
  className,
}) => {
  return (
    <button
      type="reset"
      onClick={onReset}
      disabled={disabled}
      className={cn(
        "rounded-md border border-input bg-background px-4 py-2 font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
    >
      {resetLabel}
    </button>
  );
};
