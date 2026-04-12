import { cn } from "@repo/utils";
import { FORM_INPUT_SIZE_STYLES, type FormInputSize } from "../constants";
import { useFormThemeClasses } from "../FormThemeContext";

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
  const themeClasses = useFormThemeClasses();

  return (
    <div className={cn(themeClasses.fieldWrapper, className)}>
      <label className={cn(themeClasses.label, "cursor-not-allowed")}>
        {label}
      </label>
      <input
        value={value ?? ""}
        placeholder={placeholder}
        disabled
        className={cn(
          themeClasses.input,
          FORM_INPUT_SIZE_STYLES[size],
          monospace ? "font-mono" : "",
          inputClass,
        )}
      />
    </div>
  );
}
