import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAdminAuthStore } from "@/stores/auth-store";

export function ProtectedRoute() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  const clearAuth = useAdminAuthStore((state) => state.clear);
  const location = useLocation();

  useEffect(() => {
    const onExpired = () => {
      clearAuth();
    };

    window.addEventListener("auth:expired", onExpired);
    return () => {
      window.removeEventListener("auth:expired", onExpired);
    };
  }, [clearAuth]);

  if (!accessToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
