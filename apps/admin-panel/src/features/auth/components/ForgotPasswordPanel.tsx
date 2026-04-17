import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { requestAdminPasswordResetWithFirebase } from "@/features/auth/services/admin-password-reset.service";
import { AdminAuthShell } from "@/features/auth/components/AdminAuthShell";

export function ForgotPasswordPanel() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSubmitting(true);
      setStatus("");
      setError("");

      await requestAdminPasswordResetWithFirebase(email);

      setStatus(
        "If that account exists, a password reset email has been sent. Open the link to choose a new password.",
      );
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Could not request password reset";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AdminAuthShell
      title="Forgot Password"
      subtitle="Request a password reset email for your admin account."
    >
      <form className="grid gap-3" onSubmit={onSubmit}>
        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Admin email
          </label>
          <input
            className="h-10 rounded-md border border-border bg-background px-3 text-sm outline-none ring-2 ring-transparent transition focus:border-primary focus:ring-primary/20"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="admin@hsk.academy"
            required
          />
        </div>

        {status ? (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            {status}
          </p>
        ) : null}

        {error ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="mt-1 inline-flex h-10 items-center justify-center rounded-md border border-primary bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-70"
          disabled={submitting}
        >
          {submitting ? "Sending..." : "Request reset"}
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
