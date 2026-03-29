import { Navigate } from "react-router";
import { LearnerRegisterForm } from "@/features/auth/components/LearnerRegisterForm";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";

export default function RegisterPage() {
  const accessToken = useLearnerAuthStore((state) => state.accessToken);

  if (accessToken) {
    return <Navigate to="/profile" replace />;
  }

  return <LearnerRegisterForm />;
}
