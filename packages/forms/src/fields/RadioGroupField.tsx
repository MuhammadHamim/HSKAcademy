import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import { FORM_LABEL_STYLES } from "../constants";
import { useFormThemeClasses } from "../FormThemeContext";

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
  const themeClasses = useFormThemeClasses();

  return (
    <div className={cn(themeClasses.fieldWrapper, className)}>
      {label ? (
        <label className={cn(FORM_LABEL_STYLES, themeClasses.label)}>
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
              className={themeClasses.checkable}
              {...register(name)}
            />
            <span>{option.text}</span>
          </label>
        ))}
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
