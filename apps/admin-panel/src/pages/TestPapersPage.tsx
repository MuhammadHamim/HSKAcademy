import { Navigate } from "react-router";
import { TestPapersManager } from "@/features/test-papers/TestPapersManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function TestPapersPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <TestPapersManager accessToken={accessToken} />;
}
