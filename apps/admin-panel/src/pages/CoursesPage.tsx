import { Navigate } from "react-router";
import { CoursesManager } from "@/features/courses/CoursesManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function CoursesPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <CoursesManager accessToken={accessToken} />;
}
