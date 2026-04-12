import { cn } from "@repo/utils";
import type { ButtonHTMLAttributes, FC, ReactNode } from "react";
import { useFormContext } from "react-hook-form";
import { useFormThemeClasses } from "../FormThemeContext";

type SubmitButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  isLoading?: boolean;
  disabled?: boolean;
  label?: string;
  loadingLabel?: string;
  width?: "full" | "auto";
  children?: ReactNode;
};

export const SubmitButton: FC<SubmitButtonProps> = ({
  isLoading,
  disabled = false,
  label = "Save Changes",
  loadingLabel = "Saving...",
  width = "full",
  className,
  children,
  ...props
}) => {
  const { formState } = useFormContext();
  const themeClasses = useFormThemeClasses();
  const loading = isLoading ?? formState.isSubmitting;

  return (
    <button
      type="submit"
      disabled={disabled || loading}
      className={cn(
        themeClasses.submitButton,
        width === "full" ? "w-full" : "w-auto",
        className,
      )}
      {...props}
    >
      {loading ? loadingLabel : (children ?? label)}
    </button>
  );
};
