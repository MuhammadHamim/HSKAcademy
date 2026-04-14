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
  fetchLearnerThemePreferenceFromFirestore,
  updateLearnerThemePreferenceInFirestore,
} from "@/features/auth/services/firebase-auth.service";
import type { ThemePreference } from "@repo/types";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

const THEME_STORAGE_KEY = "theme-preference";
const THEME_SOURCE_STORAGE_KEY = "theme-preference-source";
const SYSTEM_THEME_QUERY = "(prefers-color-scheme: dark)";
const REDUCE_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const THEME_TRANSITION_OVERLAY_ID = "theme-transition-overlay";
const THEME_SWEEP_DURATION = 0.82;
const THEME_SWEEP_SWAP_AT = 0.36;
const THEME_TRANSITION_ACTIVE_CLASS = "theme-transition-active";
const THEME_TRANSITION_DIRECTION_DATASET_KEY = "themeTransitionDirection";

type ViewTransitionLike = {
  finished: Promise<void>;
};

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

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
    ? "oklch(0.09 0.02 264 / 0.38)"
    : "oklch(0.985 0.008 55 / 0.34)";
}

function getThemeSweepGradient(theme: ResolvedTheme): string {
  return theme === "dark"
    ? "linear-gradient(102deg, rgba(2,6,23,0) 0%, rgba(2,6,23,0.18) 28%, rgba(2,6,23,0.74) 58%, rgba(2,6,23,0.97) 100%)"
    : "linear-gradient(102deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.3) 30%, rgba(255,255,255,0.92) 60%, rgba(255,255,255,0.99) 100%)";
}

function getThemeSweepEdgeGradient(theme: ResolvedTheme): string {
  return theme === "dark"
    ? "linear-gradient(90deg, rgba(251,191,36,0) 0%, rgba(251,191,36,0.72) 52%, rgba(251,191,36,0) 100%)"
    : "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.96) 52%, rgba(255,255,255,0) 100%)";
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

  const root = document.documentElement;
  const previousResolved =
    root.dataset.themeResolved === "dark" ? "dark" : "light";

  if (previousResolved === resolved) {
    return applyTheme(theme);
  }

  const themedDocument = document as DocumentWithViewTransition;
  const transitionDirection = resolved === "dark" ? "to-dark" : "to-light";

  if (typeof themedDocument.startViewTransition === "function") {
    root.classList.add(THEME_TRANSITION_ACTIVE_CLASS);
    root.dataset[THEME_TRANSITION_DIRECTION_DATASET_KEY] = transitionDirection;

    try {
      const transition = themedDocument.startViewTransition(() => {
        applyTheme(theme);
      });

      void transition.finished.finally(() => {
        root.classList.remove(THEME_TRANSITION_ACTIVE_CLASS);
        delete root.dataset[THEME_TRANSITION_DIRECTION_DATASET_KEY];
      });

      return resolved;
    } catch {
      root.classList.remove(THEME_TRANSITION_ACTIVE_CLASS);
      delete root.dataset[THEME_TRANSITION_DIRECTION_DATASET_KEY];
    }
  }

  const isSwitchingToDark = resolved === "dark";
  const sweepDirection = isSwitchingToDark ? 1 : -1;
  const sweepStart = sweepDirection > 0 ? -136 : 136;
  const sweepEnd = sweepDirection > 0 ? 136 : -136;

  const overlay = document.createElement("div");
  overlay.id = THEME_TRANSITION_OVERLAY_ID;
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.position = "fixed";
  overlay.style.overflow = "hidden";
  overlay.style.pointerEvents = "none";

  const ambient = document.createElement("div");
  ambient.style.position = "absolute";
  ambient.style.inset = "0";
  ambient.style.opacity = "0";
  ambient.style.backgroundColor =
    getThemeTransitionOverlayColor(previousResolved);

  const sweep = document.createElement("div");
  sweep.style.position = "absolute";
  sweep.style.inset = "-12% -42%";
  sweep.style.opacity = "0.96";
  sweep.style.background = getThemeSweepGradient(resolved);

  const edge = document.createElement("div");
  edge.style.position = "absolute";
  edge.style.top = "-8%";
  edge.style.bottom = "-8%";
  edge.style.left = "-14vw";
  edge.style.width = "42vw";
  edge.style.opacity = "0";
  edge.style.filter = "blur(1px)";
  edge.style.background = getThemeSweepEdgeGradient(resolved);

  overlay.appendChild(ambient);
  overlay.appendChild(sweep);
  overlay.appendChild(edge);
  body.appendChild(overlay);

  gsap.killTweensOf([ambient, sweep, edge]);
  gsap.set([sweep, edge], {
    xPercent: sweepStart,
    skewX: sweepDirection > 0 ? -7 : 7,
  });

  gsap
    .timeline({ defaults: { ease: "power3.inOut" } })
    .to(
      ambient,
      {
        opacity: isSwitchingToDark ? 0.44 : 0.3,
        duration: 0.2,
        ease: "sine.out",
      },
      0,
    )
    .to(
      sweep,
      {
        xPercent: sweepEnd,
        duration: THEME_SWEEP_DURATION,
      },
      0,
    )
    .to(
      edge,
      {
        xPercent: sweepEnd + sweepDirection * 4,
        opacity: 0.9,
        duration: THEME_SWEEP_DURATION * 0.94,
      },
      0.02,
    )
    .add(() => {
      applyTheme(theme);
      ambient.style.backgroundColor = getThemeTransitionOverlayColor(resolved);
    }, THEME_SWEEP_SWAP_AT)
    .to(
      ambient,
      {
        opacity: 0,
        duration: 0.28,
        ease: "sine.inOut",
      },
      0.62,
    )
    .to(
      [sweep, edge],
      {
        opacity: 0,
        duration: 0.24,
        ease: "power1.out",
        onComplete: () => {
          overlay.remove();
        },
      },
      0.66,
    );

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
  const hasActiveSession = useLearnerAuthStore((state) =>
    isAccessTokenActive(state.accessToken),
  );
  const authUserId = useLearnerAuthStore((state) => state.user?._id.trim() ?? "");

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

  const remotePreferenceLoadedForUserRef = useRef("");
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
    if (!hasActiveSession || !authUserId) {
      remotePreferenceLoadedForUserRef.current = "";
      return;
    }

    if (remotePreferenceLoadedForUserRef.current === authUserId) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const response = await fetchLearnerThemePreferenceFromFirestore(
          authUserId,
        );
        if (cancelled) {
          return;
        }

        const syncedTheme = normalizeThemePreference(response.theme);
        setThemeState({
          theme: syncedTheme,
          source: syncedTheme === "system" ? "default" : "explicit",
        });
        lastUploadedPreferenceRef.current = `${authUserId}:${syncedTheme}`;
      } catch {
        // Keep local preference when profile sync is unavailable.
      } finally {
        if (!cancelled) {
          remotePreferenceLoadedForUserRef.current = authUserId;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUserId, hasActiveSession]);

  useEffect(() => {
    if (!hasActiveSession || !authUserId) {
      return;
    }

    if (remotePreferenceLoadedForUserRef.current !== authUserId) {
      return;
    }

    const marker = `${authUserId}:${theme}`;
    if (lastUploadedPreferenceRef.current === marker) {
      return;
    }

    lastUploadedPreferenceRef.current = marker;

    void updateLearnerThemePreferenceInFirestore(authUserId, theme).catch(() => {
      // Preserve UX even if backend preference sync fails.
      lastUploadedPreferenceRef.current = "";
    });
  }, [authUserId, hasActiveSession, theme]);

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
