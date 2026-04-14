import { Navigate } from "react-router";
import { LearnerRegisterForm } from "@/features/auth/components/LearnerRegisterForm";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";

export default function RegisterPage() {
  const accessToken = useLearnerAuthStore((state) => state.accessToken);
  const hasActiveSession = isAccessTokenActive(accessToken);

  if (hasActiveSession) {
    return <Navigate to="/profile" replace />;
  }

  return <LearnerRegisterForm />;
}
