import { FormEvent, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { FcGoogle } from "react-icons/fc";
import { LogIn } from "lucide-react";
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

function getRedirectPath(state: unknown, search: string): string {
  const requestedPath = new URLSearchParams(search).get("from");
  if (requestedPath?.startsWith("/") && !requestedPath.startsWith("//")) {
    return requestedPath;
  }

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
  const [showEmailLogin, setShowEmailLogin] = useState(false);

  const redirectPath = useMemo(() => {
    return getRedirectPath(location.state, location.search);
  }, [location.search, location.state]);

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
      subtitle="Continue with Google to sync lesson completion, exercise attempts, and profile progress across devices."
    >
      <div className="mx-auto grid w-full max-w-md gap-5">
        <div className="grid gap-1">
          <h2 className="text-lg font-bold text-foreground">Welcome back</h2>
          <p className="text-sm text-muted-foreground">
            Use your Google account to continue learning.
          </p>
        </div>

        {error ? (
          <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        ) : null}

        <button
          type="button"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-red-700 bg-red-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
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

        <button
          type="button"
          className="text-sm font-semibold text-red-700 hover:text-red-800"
          onClick={() => setShowEmailLogin((shown) => !shown)}
          aria-expanded={showEmailLogin}
        >
          {showEmailLogin
            ? "Hide email and password login"
            : "Have credentials from an admin? Sign in with email"}
        </button>

        {showEmailLogin ? (
          <form className="grid gap-3" onSubmit={onSubmit}>
            <label className="grid gap-1 text-sm font-medium">
              Email
              <input
                className="h-11 rounded-md border border-border bg-background px-3"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Password
              <input
                className="h-11 rounded-md border border-border bg-background px-3"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            <button
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-foreground px-4 text-sm font-bold text-background disabled:cursor-not-allowed disabled:opacity-70"
              type="submit"
              disabled={submitting || googleSubmitting}
            >
              <LogIn className="size-4" aria-hidden />
              {submitting ? "Signing in..." : "Sign in with email"}
            </button>
          </form>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>New to HSK Academy? Use Google to get started.</span>
          <Link
            className="font-bold text-red-700 hover:text-red-800"
            to="/register"
            state={{ from: redirectPath }}
          >
            Create account
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
