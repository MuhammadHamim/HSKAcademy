import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import type { ChineseFontPreference } from "@repo/types";
import {
  fetchLearnerChineseFontPreferenceFromFirestore,
  updateLearnerChineseFontPreferenceInFirestore,
} from "@/features/auth/services/firebase-auth.service";
import {
  isAccessTokenActive,
  updateLearnerStoredUser,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

const DEFAULT_CHINESE_FONT: ChineseFontPreference = "default";
const CHINESE_FONT_STORAGE_KEY = "hsk_chinese_font_preference";

type ChineseFontContextValue = {
  chineseFont: ChineseFontPreference;
  preserveScrollPosition: () => void;
  setChineseFont: (font: ChineseFontPreference) => void;
};

export const ChineseFontContext = createContext<
  ChineseFontContextValue | undefined
>(undefined);

function normalizeChineseFont(value: unknown): ChineseFontPreference {
  return value === "simsun" ? "simsun" : DEFAULT_CHINESE_FONT;
}

function readStoredChineseFont(): ChineseFontPreference {
  if (typeof window === "undefined") {
    return DEFAULT_CHINESE_FONT;
  }

  try {
    return normalizeChineseFont(
      window.localStorage.getItem(CHINESE_FONT_STORAGE_KEY),
    );
  } catch {
    return DEFAULT_CHINESE_FONT;
  }
}

function applyChineseFont(font: ChineseFontPreference): void {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.dataset.chineseFont = font;
}

export function ChineseFontProvider({ children }: PropsWithChildren) {
  const hasActiveSession = useLearnerAuthStore((state) =>
    isAccessTokenActive(state.accessToken),
  );
  const authUserId = useLearnerAuthStore((state) => state.user?._id.trim() ?? "");
  const storedUserFont = useLearnerAuthStore(
    (state) => state.user?.chineseFontPreference,
  );
  const [chineseFont, setChineseFontState] =
    useState<ChineseFontPreference>(() => {
      const storedUserFont =
        useLearnerAuthStore.getState().user?.chineseFontPreference;
      return storedUserFont === undefined
        ? readStoredChineseFont()
        : normalizeChineseFont(storedUserFont);
    });
  const remotePreferenceLoadedForUserRef = useRef("");
  const lastUploadedPreferenceRef = useRef("");
  const pendingScrollPositionRef = useRef<{ x: number; y: number } | null>(
    null,
  );

  const preserveScrollPosition = useCallback(() => {
    if (pendingScrollPositionRef.current === null) {
      pendingScrollPositionRef.current = {
        x: window.scrollX,
        y: window.scrollY,
      };
    }
  }, []);

  const setChineseFont = useCallback(
    (nextFont: ChineseFontPreference) => {
      const normalized = normalizeChineseFont(nextFont);
      preserveScrollPosition();
      applyChineseFont(normalized);
      setChineseFontState(normalized);
      try {
        window.localStorage.setItem(CHINESE_FONT_STORAGE_KEY, normalized);
      } catch {
        // The authenticated preference remains available when storage is blocked.
      }
      updateLearnerStoredUser({ chineseFontPreference: normalized });
    },
    [preserveScrollPosition],
  );

  useLayoutEffect(() => {
    const position = pendingScrollPositionRef.current;
    if (!position || typeof window === "undefined") {
      return;
    }

    pendingScrollPositionRef.current = null;
    const root = document.documentElement;
    const previousOverflowAnchor = root.style.overflowAnchor;
    root.style.overflowAnchor = "none";
    let cancelled = false;
    const restoreScrollPosition = () => {
      if (cancelled) {
        return;
      }
      window.scrollTo({ left: position.x, top: position.y, behavior: "auto" });
    };

    restoreScrollPosition();
    const timers = [0, 50, 150, 300].map((delay) =>
      window.setTimeout(restoreScrollPosition, delay),
    );
    const animationFrame = window.requestAnimationFrame(restoreScrollPosition);
    void document.fonts?.ready.then(restoreScrollPosition);

    return () => {
      cancelled = true;
      timers.forEach((timer) => {
        window.clearTimeout(timer);
      });
      window.cancelAnimationFrame(animationFrame);
      root.style.overflowAnchor = previousOverflowAnchor;
    };
  }, [chineseFont]);

  useEffect(() => {
    applyChineseFont(chineseFont);
    try {
      window.localStorage.setItem(CHINESE_FONT_STORAGE_KEY, chineseFont);
    } catch {
      // Applying the font to the document does not depend on storage access.
    }
  }, [chineseFont]);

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
        const response =
          await fetchLearnerChineseFontPreferenceFromFirestore(authUserId);
        if (cancelled) {
          return;
        }

        const syncedFont = normalizeChineseFont(response.font);
        setChineseFontState(syncedFont);
        updateLearnerStoredUser({ chineseFontPreference: syncedFont });
        lastUploadedPreferenceRef.current = `${authUserId}:${syncedFont}`;
      } catch {
        // Keep the local preference when profile sync is unavailable.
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

    const marker = `${authUserId}:${chineseFont}`;
    if (lastUploadedPreferenceRef.current === marker) {
      return;
    }

    lastUploadedPreferenceRef.current = marker;
    void updateLearnerChineseFontPreferenceInFirestore(
      authUserId,
      chineseFont,
    ).catch(() => {
      lastUploadedPreferenceRef.current = "";
    });
  }, [
    authUserId,
    chineseFont,
    hasActiveSession,
  ]);

  useEffect(() => {
    if (storedUserFont === undefined || storedUserFont === chineseFont) {
      return;
    }

    setChineseFontState(normalizeChineseFont(storedUserFont));
  }, [chineseFont, storedUserFont]);

  const contextValue = useMemo(
    () => ({ chineseFont, preserveScrollPosition, setChineseFont }),
    [chineseFont, preserveScrollPosition, setChineseFont],
  );

  return (
    <ChineseFontContext.Provider value={contextValue}>
      {children}
    </ChineseFontContext.Provider>
  );
}

export function useChineseFont(): ChineseFontContextValue {
  const context = useContext(ChineseFontContext);

  if (!context) {
    throw new Error("useChineseFont must be used within ChineseFontProvider");
  }

  return context;
}
