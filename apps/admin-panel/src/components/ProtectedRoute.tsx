import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAdminAuthStore } from "@/stores/auth-store";

export function ProtectedRoute() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  const setAccessToken = useAdminAuthStore((state) => state.setAccessToken);
  const clearAuth = useAdminAuthStore((state) => state.clear);
  const location = useLocation();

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

  if (!accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
