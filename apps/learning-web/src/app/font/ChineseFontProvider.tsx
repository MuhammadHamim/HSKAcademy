import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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

type ChineseFontContextValue = {
  chineseFont: ChineseFontPreference;
  setChineseFont: (font: ChineseFontPreference) => void;
};

export const ChineseFontContext = createContext<
  ChineseFontContextValue | undefined
>(undefined);

function normalizeChineseFont(value: unknown): ChineseFontPreference {
  return value === "simsun" ? "simsun" : DEFAULT_CHINESE_FONT;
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
      return normalizeChineseFont(
        useLearnerAuthStore.getState().user?.chineseFontPreference,
      );
    });
  const remotePreferenceLoadedForUserRef = useRef("");
  const lastUploadedPreferenceRef = useRef("");

  const setChineseFont = useCallback((nextFont: ChineseFontPreference) => {
    const normalized = normalizeChineseFont(nextFont);
    setChineseFontState(normalized);
    updateLearnerStoredUser({ chineseFontPreference: normalized });
  }, []);

  useEffect(() => {
    applyChineseFont(chineseFont);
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
    () => ({ chineseFont, setChineseFont }),
    [chineseFont, setChineseFont],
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
