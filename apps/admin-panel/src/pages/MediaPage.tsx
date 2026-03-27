import { Navigate } from "react-router";
import { MediaUploadManager } from "@/features/content/MediaUploadManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function MediaPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <MediaUploadManager accessToken={accessToken} />;
}
