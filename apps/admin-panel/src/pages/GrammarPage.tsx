import { Navigate } from "react-router";
import { GrammarManager } from "@/features/grammar/GrammarManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function GrammarPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <GrammarManager accessToken={accessToken} />;
}
