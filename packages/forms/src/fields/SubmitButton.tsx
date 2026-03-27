import { cn } from "@repo/utils";
import type { ButtonHTMLAttributes, FC, ReactNode } from "react";
import { useFormContext } from "react-hook-form";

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
  const loading = isLoading ?? formState.isSubmitting;

  return (
    <button
      type="submit"
      disabled={disabled || loading}
      className={cn(
        "rounded-md border border-primary bg-primary px-4 py-2 font-medium text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-60",
        width === "full" ? "w-full" : "w-auto",
        className,
      )}
      {...props}
    >
      {loading ? loadingLabel : (children ?? label)}
    </button>
  );
};
