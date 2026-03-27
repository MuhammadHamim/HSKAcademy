import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import { FORM_DESCRIPTION_STYLES, FORM_MESSAGE_STYLES } from "../constants";

type SwitchFieldProps<T extends FieldValues> = {
  name: Path<T>;
  label?: string;
  description?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
};

export function SwitchField<T extends FieldValues>({
  name,
  label,
  description,
  className,
  disabled = false,
  required = false,
}: SwitchFieldProps<T>) {
  const {
    register,
    formState: { errors },
  } = useFormContext<T>();

  const error = errors[name];

  return (
    <div className={cn("space-y-1", className)}>
      <label className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
        <input
          type="checkbox"
          role="switch"
          disabled={disabled}
          className="h-4 w-4 rounded border border-input"
          {...register(name)}
        />
        <span>
          {label}
          {required ? " *" : ""}
        </span>
      </label>
      {description ? (
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {error ? (
        <p className={FORM_MESSAGE_STYLES}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
