import { useState } from "react";
import { useNavigate } from "react-router";
import {
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { z } from "zod";
import { auth } from "@/lib/firebase";
import {
  CheckboxField,
  GenericForm,
  SubmitButton,
  TextField,
} from "@/components/forms";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

const registerSchema = z
  .object({
    name: z.string().min(2, "Enter your name."),
    email: z.string().email("Enter a valid email."),
    password: z.string().min(6, "Password must be at least 6 characters."),
    confirmPassword: z.string().min(6, "Confirm your password to continue."),
    requestAdmin: z.boolean().optional(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

const initialValues: RegisterFormValues = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  requestAdmin: false,
};

type RegisterStatus = "idle" | "success" | "admin-pending";

export function RegisterPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<RegisterStatus>("idle");

  const onSubmit = async (values: RegisterFormValues) => {
    setError(null);
    try {
      const credential = await createUserWithEmailAndPassword(
        auth,
        values.email,
        values.password,
      );

      if (values.name.trim()) {
        await updateProfile(credential.user, { displayName: values.name });
      }

      if (values.requestAdmin) {
        setStatus("admin-pending");
        await signOut(auth);
        return;
      }

      setStatus("success");
    } catch (err) {
      setError("Registration failed. Please try again.");
    }
  };

  if (status !== "idle") {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="mx-auto flex min-h-screen max-w-md items-center px-6">
          <Card className="w-full">
            <CardHeader>
              <CardTitle className="text-2xl font-bold">
                {status === "admin-pending"
                  ? "Admin request submitted"
                  : "Account created"}
              </CardTitle>
              <CardDescription className="text-sm text-gray-500">
                {status === "admin-pending"
                  ? "An admin must approve your request before you can sign in."
                  : "You can now sign in and start listing items."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button type="button" onClick={() => navigate("/login")}>
                Go to login
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto flex min-h-screen max-w-md items-center px-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-2xl font-bold">Create account</CardTitle>
            <CardDescription className="text-sm text-gray-500">
              Register to list products or request admin access.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <GenericForm
              schema={registerSchema}
              initialValues={initialValues}
              onSubmit={onSubmit}
              className="space-y-4"
            >
              <TextField name="name" label="Full name" required />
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
                autoComplete="new-password"
                required
              />
              <TextField
                name="confirmPassword"
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                required
              />
              <CheckboxField
                name="requestAdmin"
                label="Request admin access"
                description="Admin accounts require approval before login."
              />
              {error ? <p className="text-sm text-red-600">{error}</p> : null}
              <SubmitButton label="Create account" />
            </GenericForm>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-gray-500">Already registered?</span>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/login")}
              >
                Sign in
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
