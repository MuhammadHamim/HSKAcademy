import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router";
import { registerLearner } from "@repo/queries";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { AuthShell } from "./AuthShell";

export function LearnerRegisterForm() {
  const navigate = useNavigate();
  const setSession = useLearnerAuthStore((state) => state.setSession);
  const toastError = useLearnerToastStore((state) => state.error);
  const toastSuccess = useLearnerToastStore((state) => state.success);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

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
      const result = await registerLearner({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      setSession(result.accessToken, result.user);
      toastSuccess("Account ready", "Your learner profile is now active.");
      navigate("/profile", { replace: true });
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Registration failed";
      setError(message);
      toastError("Registration failed", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Create Learner Account"
      subtitle="Register once and keep your progress synced while you move through lessons and practice sessions."
    >
      <form className="grid gap-3" onSubmit={onSubmit}>
        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            Full name
          </label>
          <input
            className="h-10 rounded-md border border-stone-300 px-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your name"
            required
          />
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            Email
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

        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            Password
          </label>
          <input
            className="h-10 rounded-md border border-stone-300 px-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            required
          />
        </div>

        <div className="grid gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            Confirm password
          </label>
          <input
            className="h-10 rounded-md border border-stone-300 px-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Re-enter password"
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
          disabled={submitting}
        >
          {submitting ? "Creating account..." : "Create Account"}
        </button>

        <div className="mt-2 text-xs text-stone-600">
          Already registered?{" "}
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/login"
          >
            Sign in
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
