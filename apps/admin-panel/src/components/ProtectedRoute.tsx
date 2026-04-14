import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { onIdTokenChanged } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase/client";
import { useAdminAuthStore } from "@/stores/auth-store";

export function ProtectedRoute() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  const setAccessToken = useAdminAuthStore((state) => state.setAccessToken);
  const clearAuth = useAdminAuthStore((state) => state.clear);
  const location = useLocation();
  const [isFirebaseSessionResolved, setIsFirebaseSessionResolved] =
    useState(false);
  const [hasFirebaseSession, setHasFirebaseSession] = useState(
    firebaseAuth.currentUser !== null,
  );

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(firebaseAuth, async (user) => {
      if (!user) {
        setHasFirebaseSession(false);
        setIsFirebaseSessionResolved(true);
        clearAuth();
        return;
      }

      try {
        const refreshedAccessToken = await user.getIdToken();
        if (refreshedAccessToken.trim().length > 0) {
          setAccessToken(refreshedAccessToken);
        }
      } catch {
        // Keep route state listeners as fallback for transient token refresh failures.
      }

      setHasFirebaseSession(true);
      setIsFirebaseSessionResolved(true);
    });

    return () => {
      unsubscribe();
    };
  }, [clearAuth, setAccessToken]);

  useEffect(() => {
    const onExpired = () => {
      clearAuth();
    };

    const onTokenRefreshed = (event: Event) => {
      const detail = (event as CustomEvent<{ accessToken?: string }>).detail;
      const refreshedAccessToken = detail?.accessToken;

      if (
        typeof refreshedAccessToken === "string" &&
        refreshedAccessToken.trim().length > 0
      ) {
        setAccessToken(refreshedAccessToken);
      }
    };

    window.addEventListener("auth:expired", onExpired);
    window.addEventListener(
      "auth:token-refreshed",
      onTokenRefreshed as EventListener,
    );
    return () => {
      window.removeEventListener("auth:expired", onExpired);
      window.removeEventListener(
        "auth:token-refreshed",
        onTokenRefreshed as EventListener,
      );
    };
  }, [clearAuth, setAccessToken]);

  if (!isFirebaseSessionResolved) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-3 rounded-md border border-border/60 bg-card/80 p-4 shadow-sm">
          <span
            aria-hidden
            className="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
          />
          <span className="text-sm font-medium text-muted-foreground">
            Restoring admin session...
          </span>
        </div>
      </div>
    );
  }

  if (!accessToken || !hasFirebaseSession) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
