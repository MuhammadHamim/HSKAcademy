import { Navigate } from "react-router";
import { ReadingsManager } from "@/features/readings/ReadingsManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ReadingsPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <ReadingsManager accessToken={accessToken} />;
}
