import { Navigate } from "react-router";
import { VocabularyManager } from "@/features/vocabulary/VocabularyManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function VocabularyPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <VocabularyManager accessToken={accessToken} />;
}
