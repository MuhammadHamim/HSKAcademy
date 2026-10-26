import { Navigate, useLocation } from "react-router";
import { useAuth, type Role } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";

export function RoleGate({
  role,
  children,
}: {
  role: Role;
  children: React.ReactNode;
}) {
  const { user, isLoading, role: currentRole } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Checking access
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500">Verifying your role...</p>
        </CardContent>
      </Card>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (currentRole !== role) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Access restricted
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500">
            Admin access is required. If you requested admin approval, wait for
            an existing admin to approve your account.
          </p>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
