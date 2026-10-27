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
import { getActivityClientContext } from "./activity-client-context";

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
  const sessionStartedRef = useRef(false);
  const clientContextRef = useRef(getActivityClientContext());
  const contextRef = useRef<LearnerActivityContext>({
    ...clientContextRef.current,
    routePath,
  });
  const tokenRef = useRef<string | null>(null);
  const lastInteractionAtRef = useRef(Date.now());

  const markInteraction = useCallback(() => {
    lastInteractionAtRef.current = Date.now();
  }, []);

  const updateContext = useCallback(
    (context: LearnerActivityContext) => {
      markInteraction();
      contextRef.current = { ...contextRef.current, ...context };
      if (
        document.visibilityState === "visible" &&
        sessionIdRef.current &&
        sessionStartedRef.current
      ) {
        void heartbeatLearnerActivity(
          sessionIdRef.current,
          contextRef.current,
          tokenRef.current ?? "",
          firebaseUser?.uid ?? "",
        )
          .then((succeeded) => {
            if (!succeeded) sessionStartedRef.current = false;
          })
          .catch(() => {
            sessionStartedRef.current = false;
          });
      }
    },
    [firebaseUser?.uid, markInteraction],
  );

  useEffect(() => {
    contextRef.current = { ...clientContextRef.current, routePath };
  }, [routePath]);

  useEffect(() => {
    if (!isAuthenticated || isAdmin || !firebaseUser) {
      sessionIdRef.current = null;
      sessionStartedRef.current = false;
      tokenRef.current = null;
      return;
    }

    let disposed = false;
    sessionStartedRef.current = false;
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
      if (!sessionStartedRef.current && token) {
        sessionStartedRef.current = await startLearnerActivity(
          sessionId,
          contextRef.current,
          token,
          firebaseUser.uid,
        );
      }
      if (!sessionStartedRef.current) return;
      const heartbeatSucceeded = await heartbeatLearnerActivity(
        sessionId,
        contextRef.current,
        token ?? "",
        firebaseUser.uid,
        resume,
      ).catch(() => false);
      if (!heartbeatSucceeded) sessionStartedRef.current = false;
    };

    void resolveToken().then((token) => {
      if (disposed) return;
      if (token) void syncQueuedLearnerActivity(token, firebaseUser.uid);
      if (!token) return;
      void startLearnerActivity(
        sessionId,
        contextRef.current,
        token,
        firebaseUser.uid,
      )
        .then((started) => {
          if (!disposed) sessionStartedRef.current = started;
        })
        .catch(() => undefined);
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
      if (disposed || !sessionStartedRef.current) return;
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
      sessionStartedRef.current = false;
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
