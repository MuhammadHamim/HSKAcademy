import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import type { ThemePreference } from "@repo/types";

const THEME_STORAGE_KEY = "theme-preference";
const THEME_SOURCE_STORAGE_KEY = "theme-preference-source";
const SYSTEM_THEME_QUERY = "(prefers-color-scheme: dark)";

export type ResolvedTheme = "light" | "dark";
type ThemePreferenceSource = "default" | "explicit";

type ThemeContextValue = {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  resolvedTheme: ResolvedTheme;
};

export const ThemeContext = createContext<ThemeContextValue | undefined>(
  undefined,
);

function normalizeThemePreference(value: unknown): ThemePreference {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }

  return "system";
}

function normalizeThemeSource(value: unknown): ThemePreferenceSource {
  return value === "explicit" ? "explicit" : "default";
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") {
    return "light";
  }

  return window.matchMedia(SYSTEM_THEME_QUERY).matches ? "dark" : "light";
}

function resolveTheme(theme: ThemePreference): ResolvedTheme {
  return theme === "system" ? getSystemTheme() : theme;
}

function applyTheme(theme: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(theme);

  if (typeof document === "undefined") {
    return resolved;
  }

  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  root.dataset.themePreference = theme;
  root.dataset.themeResolved = resolved;
  root.style.colorScheme = resolved;

  return resolved;
}

function readBootThemePreference(): ThemePreference {
  if (typeof document === "undefined") {
    return "system";
  }

  return normalizeThemePreference(
    document.documentElement.dataset.themePreference,
  );
}

function readBootResolvedTheme(
  fallbackPreference: ThemePreference,
): ResolvedTheme {
  if (typeof document === "undefined") {
    return resolveTheme(fallbackPreference);
  }

  const bootResolved = document.documentElement.dataset.themeResolved;
  return bootResolved === "dark" || bootResolved === "light"
    ? bootResolved
    : resolveTheme(fallbackPreference);
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const [themeState, setThemeState] = useState<{
    theme: ThemePreference;
    source: ThemePreferenceSource;
  }>(() => {
    const bootTheme = readBootThemePreference();

    if (typeof window === "undefined") {
      return {
        theme: bootTheme,
        source: "default",
      };
    }

    try {
      const storedTheme = normalizeThemePreference(
        window.localStorage.getItem(THEME_STORAGE_KEY) ?? bootTheme,
      );
      const storedSource = normalizeThemeSource(
        window.localStorage.getItem(THEME_SOURCE_STORAGE_KEY),
      );

      if (storedSource === "explicit") {
        return {
          theme: storedTheme,
          source: "explicit",
        };
      }

      return {
        theme: "system",
        source: "default",
      };
    } catch {
      return {
        theme: bootTheme,
        source: "default",
      };
    }
  });

  const theme = themeState.theme;
  const themeSource = themeState.source;

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    readBootResolvedTheme(readBootThemePreference()),
  );

  const setTheme = useCallback((nextTheme: ThemePreference) => {
    const normalized = normalizeThemePreference(nextTheme);
    setThemeState({
      theme: normalized,
      source: normalized === "system" ? "default" : "explicit",
    });
  }, []);

  useEffect(() => {
    const nextResolvedTheme = applyTheme(theme);
    setResolvedTheme(nextResolvedTheme);
  }, [theme]);

  useEffect(() => {
    if (theme !== "system" || typeof window === "undefined") {
      return;
    }

    const mediaQuery = window.matchMedia(SYSTEM_THEME_QUERY);
    const handleChange = () => {
      const nextResolvedTheme = applyTheme("system");
      setResolvedTheme(nextResolvedTheme);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, [theme]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      window.localStorage.setItem(THEME_SOURCE_STORAGE_KEY, themeSource);
    } catch {
      // Ignore localStorage failures in restricted browser contexts.
    }
  }, [theme, themeSource]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      resolvedTheme,
    }),
    [resolvedTheme, setTheme, theme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}
