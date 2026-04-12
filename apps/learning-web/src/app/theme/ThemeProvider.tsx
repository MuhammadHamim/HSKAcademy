import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { gsap } from "gsap";
import {
  fetchUserThemePreference,
  updateUserThemePreference,
} from "@repo/queries";
import type { ThemePreference } from "@repo/types";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";

const THEME_STORAGE_KEY = "theme-preference";
const THEME_SOURCE_STORAGE_KEY = "theme-preference-source";
const SYSTEM_THEME_QUERY = "(prefers-color-scheme: dark)";
const REDUCE_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const THEME_TRANSITION_OVERLAY_ID = "theme-transition-overlay";
const THEME_FADE_IN_DURATION = 0.26;
const THEME_FADE_OUT_DURATION = 0.42;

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

function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

function normalizeThemePreference(value: unknown): ThemePreference {
  return isThemePreference(value) ? value : "system";
}

function normalizeThemePreferenceSource(value: unknown): ThemePreferenceSource {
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

function shouldReduceMotion(): boolean {
  if (typeof window === "undefined") {
    return true;
  }

  return window.matchMedia(REDUCE_MOTION_QUERY).matches;
}

function getThemeTransitionOverlayColor(theme: ResolvedTheme): string {
  return theme === "dark"
    ? "oklch(0.08 0.02 264 / 0.35)"
    : "oklch(0.99 0.005 55 / 0.4)";
}

function animateThemeTransition(theme: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(theme);

  if (typeof document === "undefined") {
    return resolved;
  }

  const body = document.body;
  const existingOverlay = document.getElementById(THEME_TRANSITION_OVERLAY_ID);
  if (existingOverlay) {
    existingOverlay.remove();
  }

  if (!body || shouldReduceMotion()) {
    return applyTheme(theme);
  }

  const previousResolved =
    document.documentElement.dataset.themeResolved === "dark" ? "dark" : "light";

  const overlay = document.createElement("div");
  overlay.id = THEME_TRANSITION_OVERLAY_ID;
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.pointerEvents = "none";
  overlay.style.zIndex = "2147483647";
  overlay.style.opacity = "0";
  overlay.style.backgroundColor = getThemeTransitionOverlayColor(previousResolved);
  body.appendChild(overlay);

  gsap.killTweensOf(overlay);
  gsap.timeline({ defaults: { ease: "power3.inOut" } })
    .to(overlay, {
      opacity: 1,
      duration: THEME_FADE_IN_DURATION,
    })
    .add(() => {
      applyTheme(theme);
      overlay.style.backgroundColor = getThemeTransitionOverlayColor(resolved);
    })
    .to(overlay, {
      opacity: 0,
      duration: THEME_FADE_OUT_DURATION,
      ease: "sine.inOut",
      onComplete: () => {
        overlay.remove();
      },
    });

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
  const accessToken = useLearnerAuthStore((state) => state.accessToken.trim());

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
      const storedSource = normalizeThemePreferenceSource(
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

  const remotePreferenceLoadedForTokenRef = useRef("");
  const lastUploadedPreferenceRef = useRef("");
  const hasMountedThemeRef = useRef(false);

  const setTheme = useCallback((nextTheme: ThemePreference) => {
    const normalized = normalizeThemePreference(nextTheme);
    setThemeState({
      theme: normalized,
      source: normalized === "system" ? "default" : "explicit",
    });
  }, []);

  useEffect(() => {
    const nextResolvedTheme = hasMountedThemeRef.current
      ? animateThemeTransition(theme)
      : applyTheme(theme);
    setResolvedTheme(nextResolvedTheme);
    hasMountedThemeRef.current = true;

    if (typeof window === "undefined") {
      return;
    }

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      window.localStorage.setItem(THEME_SOURCE_STORAGE_KEY, themeSource);
    } catch {
      // Ignore storage write failures (private mode / disabled storage).
    }
  }, [theme, themeSource]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const mediaQuery = window.matchMedia(SYSTEM_THEME_QUERY);

    const handleSystemThemeChange = () => {
      if (theme !== "system") {
        return;
      }

      setResolvedTheme(applyTheme("system"));
    };

    mediaQuery.addEventListener("change", handleSystemThemeChange);

    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange);
    };
  }, [theme]);

  useEffect(() => {
    if (!accessToken) {
      remotePreferenceLoadedForTokenRef.current = "";
      return;
    }

    if (remotePreferenceLoadedForTokenRef.current === accessToken) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const response = await fetchUserThemePreference(accessToken);
        if (cancelled) {
          return;
        }

        const syncedTheme = normalizeThemePreference(response.theme);
        setThemeState({
          theme: syncedTheme,
          source: syncedTheme === "system" ? "default" : "explicit",
        });
        lastUploadedPreferenceRef.current = `${accessToken}:${syncedTheme}`;
      } catch {
        // Keep local preference when profile sync is unavailable.
      } finally {
        if (!cancelled) {
          remotePreferenceLoadedForTokenRef.current = accessToken;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    if (remotePreferenceLoadedForTokenRef.current !== accessToken) {
      return;
    }

    const marker = `${accessToken}:${theme}`;
    if (lastUploadedPreferenceRef.current === marker) {
      return;
    }

    lastUploadedPreferenceRef.current = marker;

    void updateUserThemePreference(theme, accessToken).catch(() => {
      // Preserve UX even if backend preference sync fails.
      lastUploadedPreferenceRef.current = "";
    });
  }, [accessToken, theme]);

  const contextValue = useMemo(
    () => ({ theme, setTheme, resolvedTheme }),
    [theme, setTheme, resolvedTheme],
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}
