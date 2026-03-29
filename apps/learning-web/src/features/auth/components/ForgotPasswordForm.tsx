import { FormEvent, useState } from "react";
import { Link } from "react-router";
import { requestPasswordReset } from "@repo/queries";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { AuthShell } from "./AuthShell";

export function ForgotPasswordForm() {
  const toastError = useLearnerToastStore((state) => state.error);
  const toastInfo = useLearnerToastStore((state) => state.info);

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [devToken, setDevToken] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSubmitting(true);
      setStatus("");
      setDevToken("");

      const result = await requestPasswordReset({
        email: email.trim().toLowerCase(),
      });

      setStatus("If your email exists, reset instructions were generated.");
      if (result?.resetToken) {
        setDevToken(result.resetToken);
        toastInfo("Reset token generated", "Use it in the reset form below.");
      }
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Could not request password reset";
      toastError("Reset request failed", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Forgot Password"
      subtitle="Request a reset token and set a new password to regain access to your learner account."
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

        {devToken ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <strong className="font-semibold">Development token:</strong>
            <p className="mt-1 break-all">{devToken}</p>
          </div>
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
            to="/reset-password"
          >
            Open reset form
          </Link>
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
