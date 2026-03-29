import { Navigate } from "react-router";
import { UsersManager } from "@/features/users/UsersManager";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function UsersPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <UsersManager accessToken={accessToken} />;
}
