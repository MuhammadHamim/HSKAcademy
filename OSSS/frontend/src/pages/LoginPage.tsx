import { useState } from "react";
import { useNavigate } from "react-router";
import { signInWithEmailAndPassword } from "firebase/auth";
import { z } from "zod";
import { auth } from "@/lib/firebase";
import { GenericForm, SubmitButton, TextField } from "@/components/forms";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const initialValues: LoginFormValues = {
  email: "",
  password: "",
};

export function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (values: LoginFormValues) => {
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, values.email, values.password);
      navigate("/", { replace: true });
    } catch (err) {
      setError("Login failed. Check your credentials and try again.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto flex min-h-screen max-w-md items-center px-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-2xl font-bold">Welcome back</CardTitle>
            <CardDescription className="text-sm text-gray-500">
              Sign in to manage your listings and messages.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <GenericForm
              schema={loginSchema}
              initialValues={initialValues}
              onSubmit={onSubmit}
              className="space-y-4"
            >
              <TextField
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                required
              />
              <TextField
                name="password"
                label="Password"
                type="password"
                autoComplete="current-password"
                required
              />
              {error ? <p className="text-sm text-red-600">{error}</p> : null}
              <SubmitButton label="Sign in" />
            </GenericForm>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-gray-500">New here?</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/register")}
              >
                Create account
              </Button>
            </div>
            <p className="text-xs text-gray-500">
              Admin accounts require approval before access is granted.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
