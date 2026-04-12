export type FormInputSize = "sm" | "md" | "lg";

export const FORM_LABEL_STYLES = "block text-sm font-medium text-foreground";
export const FORM_DESCRIPTION_STYLES = "text-xs text-muted-foreground";
export const FORM_MESSAGE_STYLES = "text-xs text-destructive";

export const FORM_INPUT_BASE_STYLES =
  "w-full rounded-md border border-input bg-background text-sm text-foreground shadow-sm transition-colors duration-200 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60";

export const FORM_INPUT_ERROR_STYLES =
  "border-destructive/70 focus-visible:ring-destructive";

export const FORM_CHECKABLE_BASE_STYLES =
  "h-4 w-4 rounded border border-input bg-background text-primary transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60";

export const FORM_PRIMARY_BUTTON_STYLES =
  "rounded-md border border-primary bg-primary px-4 py-2 font-medium text-primary-foreground transition-colors duration-200 hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60";

export const FORM_SECONDARY_BUTTON_STYLES =
  "rounded-md border border-input bg-background px-4 py-2 font-medium text-foreground transition-colors duration-200 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60";

export type FormThemeClasses = {
  fieldWrapper: string;
  label: string;
  description: string;
  message: string;
  input: string;
  inputError: string;
  checkable: string;
  submitButton: string;
  resetButton: string;
};

export type FormThemeClassOverrides = Partial<FormThemeClasses>;

export const DEFAULT_FORM_THEME_CLASSES: FormThemeClasses = {
  fieldWrapper: "space-y-1",
  label: FORM_LABEL_STYLES,
  description: FORM_DESCRIPTION_STYLES,
  message: FORM_MESSAGE_STYLES,
  input: FORM_INPUT_BASE_STYLES,
  inputError: FORM_INPUT_ERROR_STYLES,
  checkable: FORM_CHECKABLE_BASE_STYLES,
  submitButton: FORM_PRIMARY_BUTTON_STYLES,
  resetButton: FORM_SECONDARY_BUTTON_STYLES,
};

export function resolveFormThemeClasses(
  overrides?: FormThemeClassOverrides,
): FormThemeClasses {
  if (!overrides) {
    return DEFAULT_FORM_THEME_CLASSES;
  }

  return {
    ...DEFAULT_FORM_THEME_CLASSES,
    ...overrides,
  };
}

export const FORM_INPUT_SIZE_STYLES: Record<FormInputSize, string> = {
  sm: "px-2.5 py-1.5",
  md: "px-3 py-2",
  lg: "px-3.5 py-2.5",
};
