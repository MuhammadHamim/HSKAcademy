import { cn } from "@repo/utils";
import type { HTMLAttributes, KeyboardEventHandler, ReactNode } from "react";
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

  return (
    <div className={cn("space-y-1", className)}>
      {label ? (
        <label htmlFor={String(name)} className={FORM_LABEL_STYLES}>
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
          FORM_INPUT_BASE_STYLES,
          FORM_INPUT_SIZE_STYLES[size],
          inputClass,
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
