import { Navigate } from "react-router";
import { LearnerLoginForm } from "@/features/auth/components/LearnerLoginForm";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";

export default function LoginPage() {
  const accessToken = useLearnerAuthStore((state) => state.accessToken);

  if (accessToken) {
    return <Navigate to="/profile" replace />;
  }

  return <LearnerLoginForm />;
}
