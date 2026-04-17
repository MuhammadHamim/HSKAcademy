import { useState } from "react";
import { GenericForm, TextField } from "@repo/forms";
import { Link } from "react-router";
import { useAdminAuthStore } from "@/stores/auth-store";
import { signInAdminWithFirebase } from "@/features/auth/services/firebase-admin-auth.service";
import { AdminAuthShell } from "@/features/auth/components/AdminAuthShell";
import { z } from "zod";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPanel() {
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const setAccessToken = useAdminAuthStore((state) => state.setAccessToken);

  return (
    <AdminAuthShell
      title="Admin Login"
      subtitle="Use your admin account to manage HSK content."
      actions={<ThemeToggle />}
    >
      <GenericForm<LoginFormValues>
        schema={loginSchema}
        initialValues={{
          email: "",
          password: "",
        }}
        onSubmit={async (values) => {
          try {
            setLoading(true);
            setError("");
            const result = await signInAdminWithFirebase({
              email: values.email,
              password: values.password,
            });

            setAccessToken(result.accessToken);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Login failed");
          } finally {
            setLoading(false);
          }
        }}
      >
        <div className="mt-4 space-y-3">
          <TextField<LoginFormValues>
            name="email"
            type="email"
            label="Email"
            placeholder="Email"
            autoComplete="username"
          />
          <TextField<LoginFormValues>
            name="password"
            type="password"
            label="Password"
            placeholder="Password"
            autoComplete="new-password"
          />
          {error ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : null}
          <button
            type="submit"
            className="admin-button admin-button-primary h-10 w-full"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
          <div className="flex items-center justify-end">
            <Link
              className="text-xs font-semibold text-primary hover:text-primary/90"
              to="/login/forgot-password"
            >
              Forgot password?
            </Link>
          </div>
        </div>
      </GenericForm>
    </AdminAuthShell>
  );
}
