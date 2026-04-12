import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import {
  FORM_INPUT_ERROR_STYLES,
  FORM_INPUT_SIZE_STYLES,
  type FormInputSize,
} from "../constants";
import { useFormThemeClasses } from "../FormThemeContext";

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
  const themeClasses = useFormThemeClasses();

  return (
    <div className={cn(themeClasses.fieldWrapper, className)}>
      {label ? (
        <label htmlFor={String(name)} className={themeClasses.label}>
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
          themeClasses.input,
          error ? FORM_INPUT_ERROR_STYLES : "",
          error ? themeClasses.inputError : "",
          FORM_INPUT_SIZE_STYLES[size],
          "resize-y",
          inputClassName,
        )}
        {...register(name)}
      />
      {description ? (
        <p className={themeClasses.description}>{description}</p>
      ) : null}
      {error ? (
        <p className={themeClasses.message}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
