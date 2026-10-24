import { Navigate } from "react-router";
import { FeedbackWorkspace } from "@/features/feedback/FeedbackWorkspace";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function FeedbackPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <FeedbackWorkspace accessToken={accessToken} />;
}
