import { useEffect } from "react";
import { Navigate } from "react-router";
import { LearnerLoginForm } from "@/features/auth/components/LearnerLoginForm";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

export default function LoginPage() {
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
    return <Navigate to="/profile" replace />;
  }

  return <LearnerLoginForm />;
}
