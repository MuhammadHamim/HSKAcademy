import { Navigate } from "react-router";
import { ContentManager } from "@/features/content/ContentManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ContentPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <ContentManager accessToken={accessToken} />;
}
