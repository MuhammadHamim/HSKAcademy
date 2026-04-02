import { Navigate } from "react-router";
import { LessonsAudioManager } from "@/features/lessons/LessonsAudioManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function LessonsAudioPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <LessonsAudioManager accessToken={accessToken} />;
}
