import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import { FORM_INPUT_ERROR_STYLES, FORM_INPUT_SIZE_STYLES } from "../constants";
import { useFormThemeClasses } from "../FormThemeContext";

type FileFieldProps<T extends FieldValues> = {
  name: Path<T>;
  label?: string;
  description?: string;
  accept?: string;
  disabled?: boolean;
  className?: string;
};

export function FileField<T extends FieldValues>({
  name,
  label,
  description,
  accept,
  disabled,
  className,
}: FileFieldProps<T>) {
  const {
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<T>();

  const error = errors[name];
  const selectedFile = watch(name) as File | null | undefined;
  const themeClasses = useFormThemeClasses();

  return (
    <div className={cn(themeClasses.fieldWrapper, className)}>
      {label ? <label className={themeClasses.label}>{label}</label> : null}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        className={cn(
          themeClasses.input,
          error ? FORM_INPUT_ERROR_STYLES : "",
          error ? themeClasses.inputError : "",
          FORM_INPUT_SIZE_STYLES.md,
        )}
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          setValue(name, file as T[Path<T>], {
            shouldDirty: true,
            shouldValidate: true,
          });
        }}
      />
      {selectedFile ? (
        <p className="text-xs text-muted-foreground">{selectedFile.name}</p>
      ) : null}
      {description ? (
        <p className={themeClasses.description}>{description}</p>
      ) : null}
      {error ? (
        <p className={themeClasses.message}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
