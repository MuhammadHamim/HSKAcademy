import { cn } from "@repo/utils";
import {
  FORM_INPUT_BASE_STYLES,
  FORM_INPUT_SIZE_STYLES,
  FORM_LABEL_STYLES,
  type FormInputSize,
} from "../constants";

type ReadonlyFieldProps = {
  label: string;
  value?: string;
  placeholder?: string;
  className?: string;
  inputClass?: string;
  size?: FormInputSize;
  monospace?: boolean;
};

export function ReadonlyField({
  label,
  value,
  placeholder,
  className,
  inputClass,
  size = "md",
  monospace = false,
}: ReadonlyFieldProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <label className={cn(FORM_LABEL_STYLES, "cursor-not-allowed")}>
        {label}
      </label>
      <input
        value={value ?? ""}
        placeholder={placeholder}
        disabled
        className={cn(
          FORM_INPUT_BASE_STYLES,
          FORM_INPUT_SIZE_STYLES[size],
          monospace ? "font-mono" : "",
          inputClass,
        )}
      />
    </div>
  );
}
