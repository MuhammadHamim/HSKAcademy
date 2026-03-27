import { Navigate } from "react-router";
import { LessonsManager } from "@/features/lessons/LessonsManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function LessonsPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <LessonsManager accessToken={accessToken} />;
}
