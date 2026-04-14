import { useState } from "react";
import { GenericForm, TextField } from "@repo/forms";
import { useAdminAuthStore } from "@/stores/auth-store";
import { signInAdminWithFirebase } from "@/features/auth/services/firebase-admin-auth.service";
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
    <div className="w-full max-w-md rounded-md border border-border/60 bg-card p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black tracking-tight text-foreground">
            Admin Login
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Use your seeded admin account to manage HSK content.
          </p>
        </div>
        <ThemeToggle />
      </div>
      <GenericForm<LoginFormValues>
        schema={loginSchema}
        initialValues={{
          email: "admin@hsk.academy",
          password: "Admin@123456",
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
          />
          <TextField<LoginFormValues>
            name="password"
            type="password"
            label="Password"
            placeholder="Password"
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
        </div>
      </GenericForm>
    </div>
  );
}
