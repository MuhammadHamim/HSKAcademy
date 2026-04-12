import { FormEvent, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { loginLearner } from "@repo/queries";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { AuthShell } from "./AuthShell";

type LocationState = {
  from?: {
    pathname?: string;
  };
};

export function LearnerLoginForm() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useLearnerAuthStore((state) => state.setSession);
  const toastError = useLearnerToastStore((state) => state.error);
  const toastSuccess = useLearnerToastStore((state) => state.success);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const redirectPath = useMemo(() => {
    const state = location.state as LocationState | undefined;
    return state?.from?.pathname || "/profile";
  }, [location.state]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      const result = await loginLearner(normalizedEmail, password);
      setSession(result.accessToken, result.user);
      toastSuccess("Welcome back", "Progress sync is now active.");
      navigate(redirectPath, { replace: true });
    } catch (submitError) {
      const message =
        submitError instanceof Error ? submitError.message : "Login failed";
      setError(message);
      toastError("Sign in failed", message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Learner Login"
      subtitle="Sign in to sync lesson completion, exercise attempts, and profile progress across devices."
    >
      <form className="grid gap-3" onSubmit={onSubmit}>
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
            placeholder="Your password"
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
          {submitting ? "Signing in..." : "Sign In"}
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-600">
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/register"
          >
            Create account
          </Link>
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/forgot-password"
          >
            Forgot password
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
