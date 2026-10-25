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
  syncQueuedLearnerActivity,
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
      sessionIdRef.current
    ) {
      void heartbeatLearnerActivity(
        sessionIdRef.current,
        contextRef.current,
        tokenRef.current ?? "",
        firebaseUser?.uid ?? "",
      ).catch(() => undefined);
    }
  }, [firebaseUser?.uid, markInteraction]);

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
      try {
        const token = await refreshIdToken();
        if (!token || disposed) return null;
        tokenRef.current = token;
        return token;
      } catch {
        return null;
      }
    };

    const sendHeartbeat = async (resume = false) => {
      const isVisible = document.visibilityState === "visible";
      const isRecentlyActive =
        Date.now() - lastInteractionAtRef.current <= IDLE_TIMEOUT_MS;
      if (!isVisible || !isRecentlyActive) return;
      const token = await resolveToken();
      if (!sessionIdRef.current) return;
      await heartbeatLearnerActivity(
        sessionId,
        contextRef.current,
        token ?? "",
        firebaseUser.uid,
        resume,
      ).catch(() => undefined);
    };

    void resolveToken().then((token) => {
      if (disposed) return;
      if (token) void syncQueuedLearnerActivity(token, firebaseUser.uid);
      void startLearnerActivity(
        sessionId,
        contextRef.current,
        token ?? "",
        firebaseUser.uid,
      ).catch(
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

    const onOnline = () => {
      void resolveToken().then((token) => {
        if (token) void syncQueuedLearnerActivity(token, firebaseUser.uid);
      });
    };

    const end = () => {
      const token = tokenRef.current;
      if (disposed) return;
      void endLearnerActivity(
        sessionId,
        contextRef.current,
        token ?? "",
        firebaseUser.uid,
      ).catch(() => undefined);
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("pointerdown", markInteraction, { passive: true });
    window.addEventListener("keydown", markInteraction);
    window.addEventListener("touchstart", markInteraction, { passive: true });
    window.addEventListener("scroll", markInteraction, { passive: true });
    window.addEventListener("focus", markInteraction);
    window.addEventListener("pagehide", end);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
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
