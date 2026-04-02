import { Navigate } from "react-router";
import { ReadingsAudioManager } from "@/features/readings/ReadingsAudioManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ReadingsAudioPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <ReadingsAudioManager accessToken={accessToken} />;
}
