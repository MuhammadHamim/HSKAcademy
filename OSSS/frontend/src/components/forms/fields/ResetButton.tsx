import { cn } from "@/lib/utils";
import type { FC } from "react";
import { useFormThemeClasses } from "../FormThemeContext";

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
  const themeClasses = useFormThemeClasses();

  return (
    <button
      type="reset"
      onClick={onReset}
      disabled={disabled}
      className={cn(themeClasses.resetButton, className)}
    >
      {resetLabel}
    </button>
  );
};
