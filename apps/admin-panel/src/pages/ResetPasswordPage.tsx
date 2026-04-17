import { Navigate } from "react-router";
import { ResetPasswordPanel } from "@/features/auth/components/ResetPasswordPanel";
import { useAdminAuthStore } from "@/stores/auth-store";

export default function ResetPasswordPage() {
  const accessToken = useAdminAuthStore((state) => state.accessToken);

  if (accessToken) {
    return <Navigate to="/courses" replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <ResetPasswordPanel />
    </div>
  );
}
