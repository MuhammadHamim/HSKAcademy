import { Navigate } from "react-router";
import { FeedbackManager } from "@/features/feedback/FeedbackManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function FeedbackPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <FeedbackManager accessToken={accessToken} />;
}
