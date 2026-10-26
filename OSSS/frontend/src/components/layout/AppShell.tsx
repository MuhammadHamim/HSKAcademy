import { Outlet, useNavigate } from "react-router";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useAuth } from "@/lib/auth";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui";

export function AppShell() {
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const isAdmin = role === "admin";

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-bold">
              OSSS Marketplace
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <nav className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/")}
              >
                Marketplace
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/sell")}
              >
                Sell an item
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/messages")}
              >
                Messages
              </Button>
              {isAdmin ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/admin")}
                >
                  Admin
                </Button>
              ) : null}
            </nav>
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500">
                {user?.email ?? "Guest"} | {role ?? "visitor"}
              </span>
              {user ? (
                <Button
                  variant="outline"
                  onClick={() => signOut(auth)}
                  type="button"
                >
                  Sign out
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate("/login")}
                  >
                    Sign in
                  </Button>
                  <Button type="button" onClick={() => navigate("/register")}>
                    Register
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Outlet />
      </div>
    </div>
  );
}
