import { FormEvent, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { FcGoogle } from "react-icons/fc";
import { LockKeyhole, LogIn, Mail } from "lucide-react";
import {
  loginLearnerWithFirebase,
  loginLearnerWithGoogleFirebase,
} from "@/features/auth/services/firebase-auth.service";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { AuthShell } from "./AuthShell";

type LocationState = {
  from?: string | { pathname?: string; search?: string; hash?: string };
};

function getRedirectPath(state: unknown): string {
  if (!state || typeof state !== "object") {
    return "/profile";
  }

  const from = (state as LocationState).from;
  if (typeof from === "string" && from.startsWith("/")) {
    return from;
  }

  if (from && typeof from === "object" && from.pathname?.startsWith("/")) {
    return `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`;
  }

  return "/profile";
}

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
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const redirectPath = useMemo(() => {
    return getRedirectPath(location.state);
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
      const result = await loginLearnerWithFirebase(normalizedEmail, password);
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

  async function onGoogleSignIn() {
    try {
      setGoogleSubmitting(true);
      setError("");
      const result = await loginLearnerWithGoogleFirebase();
      setSession(result.accessToken, result.user);
      toastSuccess("Welcome back", "Progress sync is now active.");
      navigate(redirectPath, { replace: true });
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Google sign in failed";
      setError(message);
      toastError("Sign in failed", message);
    } finally {
      setGoogleSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Learner Login"
      subtitle="Sign in to sync lesson completion, exercise attempts, and profile progress across devices."
    >
      <form className="grid gap-4" onSubmit={onSubmit}>
        <div className="grid gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            <Mail size={13} aria-hidden />
            Email
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              size={15}
              aria-hidden
            />
            <input
              className="h-11 w-full rounded-md border border-stone-300 bg-white pl-10 pr-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>
        </div>

        <div className="grid gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            <LockKeyhole size={13} aria-hidden />
            Password
          </label>
          <div className="relative">
            <LockKeyhole
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              size={15}
              aria-hidden
            />
            <input
              className="h-11 w-full rounded-md border border-stone-300 bg-white pl-10 pr-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              required
            />
          </div>
        </div>

        {error ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-md border border-red-700 bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
          disabled={submitting || googleSubmitting}
        >
          <LogIn size={16} aria-hidden />
          {submitting ? "Signing in..." : "Sign In"}
        </button>

        <div className="my-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-stone-500">
          <span className="h-px flex-1 bg-stone-200" aria-hidden />
          <span>or</span>
          <span className="h-px flex-1 bg-stone-200" aria-hidden />
        </div>

        <button
          type="button"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 transition hover:border-stone-400 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-70"
          disabled={submitting || googleSubmitting}
          onClick={() => {
            void onGoogleSignIn();
          }}
        >
          <FcGoogle className="size-4" aria-hidden />
          {googleSubmitting
            ? "Connecting to Google..."
            : "Continue with Google"}
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-600">
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/register"
            state={{ from: redirectPath }}
          >
            Create account
          </Link>
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/login/forgot-password"
          >
            Forgot password
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
