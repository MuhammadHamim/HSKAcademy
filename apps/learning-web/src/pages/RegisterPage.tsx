import { Navigate, useLocation } from "react-router";
import { LearnerRegisterForm } from "@/features/auth/components/LearnerRegisterForm";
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

export default function RegisterPage() {
  const location = useLocation();
  const accessToken = useLearnerAuthStore((state) => state.accessToken);
  const hasActiveSession = isAccessTokenActive(accessToken);

  if (hasActiveSession) {
    return <Navigate to={getRedirectPath(location.state)} replace />;
  }

  return <LearnerRegisterForm redirectPath={getRedirectPath(location.state)} />;
}
