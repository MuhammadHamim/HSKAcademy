import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { onIdTokenChanged } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase/client";
import { useAdminAuthStore } from "@/stores/auth-store";
import {
  requestManagerApproval,
  resolveAdminPanelAccess,
} from "@/features/auth/services/firebase-admin-auth.service";
import { clearAdminFirebaseSession } from "@/features/auth/services/firebase-admin-auth.service";

export function ProtectedRoute() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  const setAccessToken = useAdminAuthStore((state) => state.setAccessToken);
  const accessLevel = useAdminAuthStore((state) => state.accessLevel);
  const setAccessLevel = useAdminAuthStore((state) => state.setAccessLevel);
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
        const access = await resolveAdminPanelAccess();
        setAccessLevel(access.accessLevel);
      } catch {
        // Keep route state listeners as fallback for transient token refresh failures.
        setAccessLevel("learner");
      }

      setHasFirebaseSession(true);
      setIsFirebaseSessionResolved(true);
    });

    return () => {
      unsubscribe();
    };
  }, [clearAuth, setAccessLevel, setAccessToken]);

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

  if (!accessLevel) {
    return <RouteLoadingFallback />;
  }

  if (accessLevel === "learner") {
    return <ManagerApprovalBlockedPage />;
  }

  return <Outlet />;
}

function RouteLoadingFallback() {
  return (
    <div className="p-6">
      <div className="rounded-md border border-border/60 bg-card/80 p-4 text-sm font-medium text-muted-foreground shadow-sm">
        Checking workspace access...
      </div>
    </div>
  );
}

function ManagerApprovalBlockedPage() {
  const clear = useAdminAuthStore((state) => state.clear);
  const [message, setMessage] = useState("");
  const [requesting, setRequesting] = useState(false);

  async function submitRequest() {
    try {
      setRequesting(true);
      await requestManagerApproval();
      setMessage("Your approval request was submitted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request failed.");
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Manager access is pending</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This learner account does not have approved content-manager access
          yet. An administrator must approve it before the admin workspace
          becomes available.
        </p>
        {message ? <p className="mt-4 text-sm">{message}</p> : null}
        <div className="mt-6 flex gap-3">
          <button
            className="admin-button admin-button-primary"
            type="button"
            disabled={requesting}
            onClick={() => void submitRequest()}
          >
            {requesting ? "Sending..." : "Ask for approval"}
          </button>
          <button
            className="admin-button"
            type="button"
            onClick={() => {
              clear();
              void clearAdminFirebaseSession();
            }}
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
