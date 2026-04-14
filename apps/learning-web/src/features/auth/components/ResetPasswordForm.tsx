import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  resetPasswordWithFirebase,
  verifyPasswordResetCodeWithFirebase,
} from "@/features/auth/services/firebase-auth.service";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { AuthShell } from "./AuthShell";

type ResetCodeStatus = "checking" | "valid" | "invalid";

export function ResetPasswordForm() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toastError = useLearnerToastStore((state) => state.error);
  const toastSuccess = useLearnerToastStore((state) => state.success);

  const resetMode = useMemo(() => params.get("mode") ?? "", [params]);
  const oobCode = useMemo(
    () => params.get("oobCode") ?? params.get("token") ?? "",
    [params],
  );

  const [status, setStatus] = useState<ResetCodeStatus>("checking");
  const [statusMessage, setStatusMessage] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let isActive = true;

    async function validateResetLink() {
      setStatusMessage("");
      setAccountEmail("");

      if (resetMode && resetMode !== "resetPassword") {
        setStatus("invalid");
        setStatusMessage("This email action is not a password reset link.");
        return;
      }

      const code = oobCode.trim();
      if (!code) {
        setStatus("invalid");
        setStatusMessage(
          "This reset link is missing a reset code. Request a new password reset email.",
        );
        return;
      }

      setStatus("checking");

      try {
        const email = await verifyPasswordResetCodeWithFirebase(code);
        if (!isActive) {
          return;
        }

        setAccountEmail(email);
        setStatus("valid");
      } catch (verifyError) {
        if (!isActive) {
          return;
        }

        const message =
          verifyError instanceof Error
            ? verifyError.message
            : "This reset link is invalid or expired. Request a new password reset email.";
        setStatus("invalid");
        setStatusMessage(message);
      }
    }

    void validateResetLink();

    return () => {
      isActive = false;
    };
  }, [oobCode, resetMode]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const code = oobCode.trim();

    if (status !== "valid") {
      setError(
        statusMessage ||
          "This reset link is invalid or expired. Request a new password reset email.",
      );
      return;
    }

    if (!code) {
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
      await resetPasswordWithFirebase({
        oobCode: code,
        newPassword: password,
      });
      toastSuccess(
        "Password updated",
        "You can now sign in with your new password.",
      );
      navigate("/login", { replace: true });
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Reset password failed";
      setError(message);
      toastError("Reset failed", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Reset Password"
      subtitle="Open your reset email link, then choose a new secure password for your learner account."
    >
      <form className="grid gap-3" onSubmit={onSubmit}>
        <div className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">
          {status === "checking" ? <p>Validating reset link...</p> : null}
          {status === "valid" ? (
            <p>
              Resetting password for <strong>{accountEmail}</strong>.
            </p>
          ) : null}
          {status === "invalid" ? <p>{statusMessage}</p> : null}
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            New password
          </label>
          <input
            className="h-10 rounded-md border border-stone-300 px-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            disabled={status !== "valid" || submitting}
            required
          />
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            Confirm new password
          </label>
          <input
            className="h-10 rounded-md border border-stone-300 px-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Re-enter password"
            disabled={status !== "valid" || submitting}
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
          className="mt-1 inline-flex h-10 items-center justify-center rounded-md border border-red-700 bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
          disabled={submitting || status !== "valid"}
        >
          {submitting ? "Updating..." : "Update password"}
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-600">
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/login/forgot-password"
          >
            Request new reset email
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
