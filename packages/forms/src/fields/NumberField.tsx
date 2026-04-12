import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import {
  FORM_INPUT_ERROR_STYLES,
  FORM_INPUT_SIZE_STYLES,
  type FormInputSize,
} from "../constants";
import { useFormThemeClasses } from "../FormThemeContext";

type NumberFieldProps<T extends FieldValues> = {
  name: Path<T>;
  label?: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  inputClass?: string;
  size?: FormInputSize;
};

export function NumberField<T extends FieldValues>({
  name,
  label,
  description,
  placeholder,
  required = false,
  disabled = false,
  min,
  max,
  step,
  className,
  inputClass,
  size = "md",
}: NumberFieldProps<T>) {
  const {
    register,
    setValue,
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
        type="number"
        placeholder={placeholder}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        className={cn(
          themeClasses.input,
          error ? FORM_INPUT_ERROR_STYLES : "",
          error ? themeClasses.inputError : "",
          FORM_INPUT_SIZE_STYLES[size],
          inputClass,
        )}
        {...register(name, {
          onChange: (event) => {
            const raw = event.target.value;
            setValue(
              name,
              (raw === "" ? undefined : Number(raw)) as T[Path<T>],
              {
                shouldDirty: true,
                shouldValidate: true,
              },
            );
          },
        })}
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
