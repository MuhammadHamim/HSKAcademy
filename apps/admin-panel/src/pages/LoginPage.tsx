import { Navigate } from "react-router";
import { LoginPanel } from "@/features/auth/LoginPanel";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function LoginPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (accessToken) {
    return <Navigate to="/courses" replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <LoginPanel />
    </div>
  );
}
