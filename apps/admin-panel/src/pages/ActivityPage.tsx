import { Navigate } from "react-router";
import { ActivityManager } from "@/features/activity/ActivityManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ActivityPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);
  if (!accessToken) return <Navigate to="/login" replace />;
  return <ActivityManager accessToken={accessToken} />;
}
