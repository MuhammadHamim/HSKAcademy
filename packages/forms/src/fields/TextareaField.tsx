import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import {
  FORM_DESCRIPTION_STYLES,
  FORM_INPUT_BASE_STYLES,
  FORM_INPUT_SIZE_STYLES,
  FORM_LABEL_STYLES,
  FORM_MESSAGE_STYLES,
  type FormInputSize,
} from "../constants";

type TextareaFieldProps<T extends FieldValues> = {
  name: Path<T>;
  label?: string;
  description?: string;
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  size?: FormInputSize;
  rows?: number;
};

export function TextareaField<T extends FieldValues>({
  name,
  label,
  description,
  required = false,
  placeholder,
  disabled = false,
  className,
  inputClassName,
  size = "md",
  rows = 4,
}: TextareaFieldProps<T>) {
  const {
    register,
    formState: { errors },
  } = useFormContext<T>();

  const error = errors[name];

  return (
    <div className={cn("space-y-1", className)}>
      {label ? (
        <label htmlFor={String(name)} className={FORM_LABEL_STYLES}>
          {label}
          {required ? " *" : ""}
        </label>
      ) : null}
      <textarea
        id={String(name)}
        rows={rows}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          FORM_INPUT_BASE_STYLES,
          FORM_INPUT_SIZE_STYLES[size],
          "resize-y",
          inputClassName,
        )}
        {...register(name)}
      />
      {description ? (
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {error ? (
        <p className={FORM_MESSAGE_STYLES}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
