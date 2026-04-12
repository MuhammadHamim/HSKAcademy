import { cn } from "@repo/utils";
import type { ReactNode } from "react";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import {
  FORM_INPUT_ERROR_STYLES,
  FORM_INPUT_SIZE_STYLES,
  type FormInputSize,
} from "../constants";
import { useFormThemeClasses } from "../FormThemeContext";

type SelectOption = { value: string; label?: string; text?: string };

type SelectFieldProps<T extends FieldValues> = {
  name: Path<T>;
  label?: string | ReactNode;
  description?: string;
  placeholder?: string;
  options: SelectOption[];
  required?: boolean;
  disabled?: boolean;
  className?: string;
  inputClass?: string;
  size?: FormInputSize;
};

export function SelectField<T extends FieldValues>({
  name,
  label,
  description,
  placeholder,
  options,
  required = false,
  disabled = false,
  className,
  inputClass,
  size = "md",
}: SelectFieldProps<T>) {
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
      <div className="relative">
        <select
          id={String(name)}
          disabled={disabled}
          className={cn(
            themeClasses.input,
            error ? FORM_INPUT_ERROR_STYLES : "",
            error ? themeClasses.inputError : "",
            FORM_INPUT_SIZE_STYLES[size],
            "appearance-none cursor-pointer pr-9",
            inputClass,
          )}
          {...register(name)}
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label ?? option.text ?? option.value}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground"
        >
          ▾
        </span>
      </div>
      {description ? (
        <p className={themeClasses.description}>{description}</p>
      ) : null}
      {error ? (
        <p className={themeClasses.message}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
