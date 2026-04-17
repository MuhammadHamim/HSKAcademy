import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  resetAdminPasswordWithFirebase,
  verifyAdminPasswordResetCodeWithFirebase,
} from "@/features/auth/services/admin-password-reset.service";
import { AdminAuthShell } from "@/features/auth/components/AdminAuthShell";

type ResetState = "checking" | "valid" | "invalid";

export function ResetPasswordPanel() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mode = useMemo(() => searchParams.get("mode") ?? "", [searchParams]);
  const oobCode = useMemo(
    () => searchParams.get("oobCode") ?? searchParams.get("token") ?? "",
    [searchParams],
  );

  const [state, setState] = useState<ResetState>("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function validateResetLink() {
      setError("");
      setEmail("");

      if (mode && mode !== "resetPassword") {
        if (active) {
          setState("invalid");
          setError("This email action is not a password reset link.");
        }
        return;
      }

      const resetCode = oobCode.trim();
      if (!resetCode) {
        if (active) {
          setState("invalid");
          setError("This reset link is missing a reset code. Request a new password reset email.");
        }
        return;
      }

      if (active) {
        setState("checking");
      }

      try {
        const resolvedEmail = await verifyAdminPasswordResetCodeWithFirebase(
          resetCode,
        );

        if (!active) {
          return;
        }

        setEmail(resolvedEmail);
        setState("valid");
      } catch (submitError) {
        if (!active) {
          return;
        }

        const message =
          submitError instanceof Error
            ? submitError.message
            : "This reset link is invalid or expired. Request a new password reset email.";

        setState("invalid");
        setError(message);
      }
    }

    void validateResetLink();

    return () => {
      active = false;
    };
  }, [mode, oobCode]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (state !== "valid") {
      setError(
        error ||
          "This reset link is invalid or expired. Request a new password reset email.",
      );
      return;
    }

    if (!oobCode.trim()) {
      setError("Reset code is required.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Password confirmation does not match.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      await resetAdminPasswordWithFirebase({
        oobCode,
        newPassword: password,
      });

      navigate("/login", { replace: true });
    } catch (submitError) {
      const message =
        submitError instanceof Error ? submitError.message : "Reset password failed";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AdminAuthShell
      title="Reset Password"
      subtitle="Open your reset email link, then choose a new secure password for your admin account."
    >
      <form className="grid gap-3" onSubmit={onSubmit}>
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {state === "checking" ? <p>Validating reset link...</p> : null}
          {state === "valid" ? (
            <p>
              Resetting password for <strong>{email}</strong>.
            </p>
          ) : null}
          {state === "invalid" ? <p>{error}</p> : null}
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            New password
          </label>
          <input
            className="h-10 rounded-md border border-border bg-background px-3 text-sm outline-none ring-2 ring-transparent transition focus:border-primary focus:ring-primary/20"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            required
          />
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Confirm new password
          </label>
          <input
            className="h-10 rounded-md border border-border bg-background px-3 text-sm outline-none ring-2 ring-transparent transition focus:border-primary focus:ring-primary/20"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Repeat the new password"
            required
          />
        </div>

        {error ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="mt-1 inline-flex h-10 items-center justify-center rounded-md border border-primary bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-70"
          disabled={submitting || state !== "valid"}
        >
          {submitting ? "Updating..." : "Reset password"}
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Link className="font-semibold text-primary hover:text-primary/90" to="/login">
            Back to login
          </Link>
        </div>
      </form>
    </AdminAuthShell>
  );
}
