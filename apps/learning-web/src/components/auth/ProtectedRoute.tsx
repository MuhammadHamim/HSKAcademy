import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth";

type ProtectedRouteProps = {
  children?: React.ReactNode;
  redirectTo?: string;
};

export function ProtectedRoute({
  children,
  redirectTo = "/login",
}: ProtectedRouteProps) {
  const location = useLocation();
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <section className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm">
        <h2 className="text-base font-semibold text-stone-800">
          Checking session...
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Loading your account and synced profile.
        </p>
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={redirectTo}
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (children) {
    return <>{children}</>;
  }

  return <Outlet />;
}
