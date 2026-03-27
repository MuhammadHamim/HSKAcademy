import { Navigate } from "react-router";
import { ImportExportManager } from "@/features/content/ImportExportManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ImportExportPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <ImportExportManager accessToken={accessToken} />;
}
