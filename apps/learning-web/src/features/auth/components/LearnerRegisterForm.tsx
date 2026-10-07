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
      subtitle="Continue with Google to create your learner profile and keep your progress synced across devices."
    >
      <div className="mx-auto grid w-full max-w-md gap-5">
        <div className="grid gap-1">
          <h2 className="text-lg font-bold text-foreground">Start learning</h2>
          <p className="text-sm text-muted-foreground">
            Create your learner profile with your Google account.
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
              void onGoogleRegister();
            }}
        >
            <FcGoogle className="size-4" aria-hidden />
            {googleSubmitting ? "Connecting to Google..." : "Register with Google"}
        </button>

        <div className="flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>Already have an account?</span>
          <Link
            className="font-bold text-red-700 hover:text-red-800"
            to="/login"
            state={{ from: redirectPath }}
          >
            Sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
