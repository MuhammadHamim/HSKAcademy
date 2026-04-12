import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import { useFormThemeClasses } from "../FormThemeContext";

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
  const themeClasses = useFormThemeClasses();

  return (
    <div className={cn(themeClasses.fieldWrapper, className)}>
      <label className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
        <input
          type="checkbox"
          role="switch"
          disabled={disabled}
          className={themeClasses.checkable}
          {...register(name)}
        />
        <span>
          {label}
          {required ? " *" : ""}
        </span>
      </label>
      {description ? (
        <p className={themeClasses.description}>{description}</p>
      ) : null}
      {error ? (
        <p className={themeClasses.message}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
