import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import {
  FORM_DESCRIPTION_STYLES,
  FORM_LABEL_STYLES,
  FORM_MESSAGE_STYLES,
} from "../constants";

type RadioOption = { value: string; text: string };

type RadioGroupFieldProps<T extends FieldValues> = {
  name: Path<T>;
  options: RadioOption[];
  label?: string;
  description?: string;
  required?: boolean;
  className?: string;
  orientation?: "horizontal" | "vertical";
};

export function RadioGroupField<T extends FieldValues>({
  name,
  options,
  label,
  description,
  required = false,
  className,
  orientation = "vertical",
}: RadioGroupFieldProps<T>) {
  const {
    register,
    watch,
    formState: { errors },
  } = useFormContext<T>();

  const error = errors[name];
  const selected = watch(name);

  return (
    <div className={cn("space-y-1", className)}>
      {label ? (
        <label className={FORM_LABEL_STYLES}>
          {label}
          {required ? " *" : ""}
        </label>
      ) : null}
      <div
        className={cn(
          "gap-3",
          orientation === "horizontal" ? "flex flex-wrap" : "grid",
        )}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className="inline-flex items-center gap-2 text-sm"
          >
            <input
              type="radio"
              value={option.value}
              checked={String(selected ?? "") === option.value}
              className="h-4 w-4 border border-input"
              {...register(name)}
            />
            <span>{option.text}</span>
          </label>
        ))}
      </div>
      {description ? (
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {error ? (
        <p className={FORM_MESSAGE_STYLES}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
