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
        type="number"
        placeholder={placeholder}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        className={cn(
          FORM_INPUT_BASE_STYLES,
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
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {error ? (
        <p className={FORM_MESSAGE_STYLES}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
