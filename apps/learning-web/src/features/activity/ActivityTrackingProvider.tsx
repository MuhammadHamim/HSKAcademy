import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { useAuth } from "@/hooks/useAuth";
import type { LearnerActivityContext } from "@repo/types";
import {
  endLearnerActivity,
  heartbeatLearnerActivity,
  startLearnerActivity,
} from "./activity.service";

const HEARTBEAT_INTERVAL_MS = 15_000;
const IDLE_TIMEOUT_MS = 6 * 60 * 1000;

type ActivityTrackingValue = {
  updateContext: (context: LearnerActivityContext) => void;
};

const ActivityTrackingContext = createContext<ActivityTrackingValue | null>(
  null,
);

export function ActivityTrackingProvider({
  routePath,
  children,
}: {
  routePath: string;
  children: ReactNode;
}) {
  const { firebaseUser, isAdmin, isAuthenticated, refreshIdToken } = useAuth();
  const sessionIdRef = useRef<string | null>(null);
  const contextRef = useRef<LearnerActivityContext>({ routePath });
  const tokenRef = useRef<string | null>(null);
  const lastInteractionAtRef = useRef(Date.now());

  const markInteraction = useCallback(() => {
    lastInteractionAtRef.current = Date.now();
  }, []);

  const updateContext = useCallback((context: LearnerActivityContext) => {
    markInteraction();
    contextRef.current = { ...contextRef.current, ...context };
    if (
      document.visibilityState === "visible" &&
      sessionIdRef.current &&
      tokenRef.current
    ) {
      void heartbeatLearnerActivity(
        sessionIdRef.current,
        contextRef.current,
        tokenRef.current,
      ).catch(() => undefined);
    }
  }, [markInteraction]);

  useEffect(() => {
    contextRef.current = { routePath };
  }, [routePath]);

  useEffect(() => {
    if (!isAuthenticated || isAdmin || !firebaseUser) {
      sessionIdRef.current = null;
      tokenRef.current = null;
      return;
    }

    let disposed = false;
    const sessionId = crypto.randomUUID();
    sessionIdRef.current = sessionId;

    const resolveToken = async () => {
      const token = await refreshIdToken();
      if (!token || disposed) return null;
      tokenRef.current = token;
      return token;
    };

    const sendHeartbeat = async (resume = false) => {
      const isVisible = document.visibilityState === "visible";
      const isRecentlyActive =
        Date.now() - lastInteractionAtRef.current <= IDLE_TIMEOUT_MS;
      if (!isVisible || !isRecentlyActive) return;
      const token = await resolveToken();
      if (!token || !sessionIdRef.current) return;
      await heartbeatLearnerActivity(
        sessionId,
        contextRef.current,
        token,
        resume,
      ).catch(() => undefined);
    };

    void resolveToken().then((token) => {
      if (!token || disposed) return;
      void startLearnerActivity(sessionId, contextRef.current, token).catch(
        () => undefined,
      );
    });

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void sendHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        markInteraction();
        void sendHeartbeat(true);
      }
    };

    const end = () => {
      const token = tokenRef.current;
      if (!token || disposed) return;
      void endLearnerActivity(sessionId, contextRef.current, token).catch(
        () => undefined,
      );
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pointerdown", markInteraction, { passive: true });
    window.addEventListener("keydown", markInteraction);
    window.addEventListener("touchstart", markInteraction, { passive: true });
    window.addEventListener("scroll", markInteraction, { passive: true });
    window.addEventListener("focus", markInteraction);
    window.addEventListener("pagehide", end);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pointerdown", markInteraction);
      window.removeEventListener("keydown", markInteraction);
      window.removeEventListener("touchstart", markInteraction);
      window.removeEventListener("scroll", markInteraction);
      window.removeEventListener("focus", markInteraction);
      window.removeEventListener("pagehide", end);
      end();
      disposed = true;
      if (sessionIdRef.current === sessionId) sessionIdRef.current = null;
    };
  }, [
    firebaseUser,
    isAdmin,
    isAuthenticated,
    markInteraction,
    refreshIdToken,
    routePath,
  ]);

  const value = useMemo(() => ({ updateContext }), [updateContext]);
  return (
    <ActivityTrackingContext.Provider value={value}>
      {children}
    </ActivityTrackingContext.Provider>
  );
}

export function useActivityTracking(): ActivityTrackingValue {
  const value = useContext(ActivityTrackingContext);
  if (!value) throw new Error("useActivityTracking must be inside provider");
  return value;
}
