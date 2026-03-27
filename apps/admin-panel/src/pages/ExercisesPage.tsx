import { Navigate } from "react-router";
import { ExercisesManager } from "@/features/exercises/ExercisesManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ExercisesPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <ExercisesManager accessToken={accessToken} />;
}
