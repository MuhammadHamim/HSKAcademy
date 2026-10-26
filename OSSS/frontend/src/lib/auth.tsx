import * as React from "react";
import { onAuthStateChanged, getIdTokenResult, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

export type Role = "user" | "admin";

export type AuthState = {
  user: User | null;
  role: Role | null;
  isLoading: boolean;
};

const AuthContext = React.createContext<AuthState>({
  user: null,
  role: null,
  isLoading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<AuthState>({
    user: null,
    role: null,
    isLoading: true,
  });

  React.useEffect(() => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setState({ user: null, role: null, isLoading: false });
        return;
      }

      try {
        const token = await getIdTokenResult(firebaseUser, true);
        const claimRole = (token.claims.role as string | undefined) ?? "user";
        const role: Role = claimRole === "admin" ? "admin" : "user";

        setState({ user: firebaseUser, role, isLoading: false });
      } catch (error) {
        setState({ user: firebaseUser, role: "user", isLoading: false });
      }
    });
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return React.useContext(AuthContext);
}
