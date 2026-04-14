import { FormEvent, useState } from "react";
import { Link } from "react-router";
import { requestPasswordResetWithFirebase } from "@/features/auth/services/firebase-auth.service";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { AuthShell } from "./AuthShell";

export function ForgotPasswordForm() {
  const toastError = useLearnerToastStore((state) => state.error);
  const toastInfo = useLearnerToastStore((state) => state.info);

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

      await requestPasswordResetWithFirebase(email.trim().toLowerCase());

      setStatus(
        "If this email exists, Firebase sent a reset link. Open it from your inbox to set a new password.",
      );
      toastInfo(
        "Check your inbox",
        "Use the reset email link to continue securely.",
      );
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Could not request password reset";
      setError(message);
      toastError("Reset request failed", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Forgot Password"
      subtitle="Request a password reset email link to regain access to your learner account."
    >
      <form className="grid gap-3" onSubmit={onSubmit}>
        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            Account email
          </label>
          <input
            className="h-10 rounded-md border border-stone-300 px-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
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
          className="mt-1 inline-flex h-10 items-center justify-center rounded-md border border-red-700 bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
          disabled={submitting}
        >
          {submitting ? "Sending..." : "Request reset"}
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-600">
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/login"
          >
            Back to login
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
