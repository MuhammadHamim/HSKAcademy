export type FormInputSize = "sm" | "md" | "lg";

export const FORM_LABEL_STYLES = "block text-sm font-medium text-foreground";
export const FORM_DESCRIPTION_STYLES = "text-xs text-muted-foreground";
export const FORM_MESSAGE_STYLES = "text-xs text-destructive";

export const FORM_INPUT_BASE_STYLES =
  "w-full rounded-md border border-input bg-background text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50";

export const FORM_INPUT_SIZE_STYLES: Record<FormInputSize, string> = {
  sm: "px-2.5 py-1.5",
  md: "px-3 py-2",
  lg: "px-3.5 py-2.5",
};
