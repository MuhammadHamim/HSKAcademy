import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext } from "react-hook-form";
import {
  FORM_DESCRIPTION_STYLES,
  FORM_INPUT_BASE_STYLES,
  FORM_INPUT_SIZE_STYLES,
  FORM_LABEL_STYLES,
  FORM_MESSAGE_STYLES,
} from "../constants";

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

  return (
    <div className={cn("space-y-1", className)}>
      {label ? <label className={FORM_LABEL_STYLES}>{label}</label> : null}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        className={cn(FORM_INPUT_BASE_STYLES, FORM_INPUT_SIZE_STYLES.md)}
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
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {error ? (
        <p className={FORM_MESSAGE_STYLES}>{error.message as string}</p>
      ) : null}
    </div>
  );
}
