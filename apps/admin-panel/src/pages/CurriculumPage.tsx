import { Navigate } from "react-router";
import { CurriculumWorkspace } from "@/features/curriculum/CurriculumWorkspace";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function CurriculumPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <CurriculumWorkspace accessToken={accessToken} />;
}
