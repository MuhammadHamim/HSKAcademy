import { createContext, useContext } from "react";
import { DEFAULT_FORM_THEME_CLASSES, type FormThemeClasses } from "./constants";

const FormThemeContext = createContext<FormThemeClasses>(
  DEFAULT_FORM_THEME_CLASSES,
);

export const FormThemeProvider = FormThemeContext.Provider;

export function useFormThemeClasses(): FormThemeClasses {
  return useContext(FormThemeContext);
}
