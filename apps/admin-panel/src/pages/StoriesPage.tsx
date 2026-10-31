import { Navigate } from "react-router";
import { useAdminAuthStore } from "@/stores/auth-store";
import { StoriesManager } from "@/features/stories/StoriesManager";
export default function StoriesPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  if (!accessToken) return <Navigate to="/login" replace />;
  return <StoriesManager accessToken={accessToken} />;
}
