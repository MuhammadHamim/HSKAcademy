import { Navigate } from "react-router";
import { VocabularyExportManager } from "@/features/vocabulary/VocabularyExportManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function VocabularyExportPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <VocabularyExportManager accessToken={accessToken} />;
}
