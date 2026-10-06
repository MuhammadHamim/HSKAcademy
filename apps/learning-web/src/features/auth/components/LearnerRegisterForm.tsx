import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router";
import { FcGoogle } from "react-icons/fc";
import { LockKeyhole, Mail, UserPlus, UserRound } from "lucide-react";
import {
  registerLearnerWithFirebase,
  registerLearnerWithGoogleFirebase,
} from "@/features/auth/services/firebase-auth.service";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { useLearnerToastStore } from "@/stores/learner-toast-store";
import { AuthShell } from "./AuthShell";

type LearnerRegisterFormProps = {
  redirectPath?: string;
};

export function LearnerRegisterForm({
  redirectPath = "/profile",
}: LearnerRegisterFormProps) {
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
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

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
      const result = await registerLearnerWithFirebase({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      setSession(result.accessToken, result.user);
      toastSuccess("Account ready", "Your learner profile is now active.");
      navigate(redirectPath, { replace: true });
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

  async function onGoogleRegister() {
    try {
      setGoogleSubmitting(true);
      setError("");
      const result = await registerLearnerWithGoogleFirebase();
      setSession(result.accessToken, result.user);
      toastSuccess("Account ready", "Your learner profile is now active.");
      navigate(redirectPath, { replace: true });
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Google registration failed";
      setError(message);
      toastError("Registration failed", message);
    } finally {
      setGoogleSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Create Learner Account"
      subtitle="Register once and keep your progress synced while you move through lessons and practice sessions."
    >
      <form className="grid gap-4" onSubmit={onSubmit}>
        <div className="grid gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            <UserRound size={13} aria-hidden />
            Full name
          </label>
          <div className="relative">
            <UserRound
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              size={15}
              aria-hidden
            />
            <input
              className="h-11 w-full rounded-md border border-stone-300 bg-white pl-10 pr-3 text-sm outline-none ring-red-200 transition focus:border-red-300 focus:ring-2"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
              required
            />
          </div>
        </div>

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
              placeholder="At least 8 characters"
              required
            />
          </div>
        </div>

        <div className="grid gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-stone-600">
            <LockKeyhole size={13} aria-hidden />
            Confirm password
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
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter password"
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
          <UserPlus size={16} aria-hidden />
          {submitting ? "Creating account..." : "Create Account"}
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
            void onGoogleRegister();
          }}
        >
          <FcGoogle className="size-4" aria-hidden />
          {googleSubmitting
            ? "Connecting to Google..."
            : "Register with Google"}
        </button>

        <div className="mt-2 text-xs text-stone-600">
          Already registered?{" "}
          <Link
            className="font-semibold text-red-700 hover:text-red-800"
            to="/login"
            state={{ from: redirectPath }}
          >
            Sign in
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
