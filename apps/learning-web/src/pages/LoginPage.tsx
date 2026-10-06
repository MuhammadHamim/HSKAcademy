import { useEffect } from "react";
import { Navigate, useLocation } from "react-router";
import { LearnerLoginForm } from "@/features/auth/components/LearnerLoginForm";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

function getRedirectPath(state: unknown): string {
  if (!state || typeof state !== "object") {
    return "/profile";
  }

  const from = (state as { from?: unknown }).from;
  return typeof from === "string" && from.startsWith("/")
    ? from
    : "/profile";
}

export default function LoginPage() {
  const location = useLocation();
  const accessToken = useLearnerAuthStore((state) => state.accessToken);
  const clearSession = useLearnerAuthStore((state) => state.clearSession);

  const hasActiveSession = isAccessTokenActive(accessToken);

  useEffect(() => {
    if (!accessToken || hasActiveSession) {
      return;
    }

    clearSession();
  }, [accessToken, clearSession, hasActiveSession]);

  if (hasActiveSession) {
    return <Navigate to={getRedirectPath(location.state)} replace />;
  }

  return <LearnerLoginForm />;
}
