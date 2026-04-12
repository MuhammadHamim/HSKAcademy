import { cn } from "@repo/utils";
import type { HTMLAttributes, KeyboardEventHandler, ReactNode } from "react";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import {
  FORM_INPUT_ERROR_STYLES,
  FORM_INPUT_SIZE_STYLES,
  type FormInputSize,
} from "../constants";
import { useFormThemeClasses } from "../FormThemeContext";

type TextFieldProps<T extends FieldValues> = {
  name: Path<T>;
  label?: string | ReactNode;
  description?: string;
  type?: "text" | "email" | "number" | "password" | "tel" | "url" | "date";
  placeholder?: string;
  required?: boolean;
  className?: string;
  inputClass?: string;
  disabled?: boolean;
  autoComplete?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  autoFocus?: boolean;
  maxLength?: number;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
  size?: FormInputSize;
};

export function TextField<T extends FieldValues>({
  name,
  label,
  description,
  type = "text",
  placeholder,
  required = false,
  className,
  inputClass,
  disabled = false,
  autoComplete,
  inputMode,
  autoFocus,
  maxLength,
  onKeyDown,
  size = "md",
}: TextFieldProps<T>) {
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
      <input
        id={String(name)}
        type={type}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete={autoComplete}
        inputMode={inputMode}
        autoFocus={autoFocus}
        maxLength={maxLength}
        onKeyDown={onKeyDown}
        className={cn(
          themeClasses.input,
          error ? FORM_INPUT_ERROR_STYLES : "",
          error ? themeClasses.inputError : "",
          FORM_INPUT_SIZE_STYLES[size],
          inputClass,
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
