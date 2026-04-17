import { Navigate } from "react-router";
import { ForgotPasswordPanel } from "@/features/auth/components/ForgotPasswordPanel";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ForgotPasswordPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (accessToken) {
    return <Navigate to="/courses" replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <ForgotPasswordPanel />
    </div>
  );
}
