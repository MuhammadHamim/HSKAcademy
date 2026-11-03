import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  ChineseFontPreference,
  IUser,
  ManagerStatus,
  ThemePreference,
  UserRole,
  UserStatus,
} from "@repo/types";
import {
  onAuthStateChanged,
  onIdTokenChanged,
  signOut,
  type ParsedToken,
  type User,
} from "firebase/auth";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/lib/firebase/client";

type AuthContextValue = {
  firebaseUser: User | null;
  profile: IUser | null;
  loading: boolean;
  error: Error | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  refreshIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  signOutUser: () => Promise<void>;
  updateUserProfile: (patch: {
    name?: string;
    themePreference?: ThemePreference;
    chineseFontPreference?: ChineseFontPreference;
  }) => Promise<void>;
};

type FirestoreErrorLike = {
  message?: unknown;
};

const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
const DEFAULT_CHINESE_FONT_PREFERENCE: ChineseFontPreference = "default";

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function normalizeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function normalizeEmail(value: unknown): string {
  return normalizeString(value).toLowerCase();
}

function normalizeRole(value: unknown): UserRole {
  return value === "admin" ? "admin" : "learner";
}

function normalizeStatus(value: unknown): UserStatus {
  return value === "inactive" ? "inactive" : "active";
}

function normalizeManagerStatus(value: unknown): ManagerStatus {
  return value === "approved" ||
    value === "pending" ||
    value === "revoked"
    ? value
    : "none";
}

function normalizeThemePreference(value: unknown): ThemePreference {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }

  return DEFAULT_THEME_PREFERENCE;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  if (isRecord(error)) {
    const message = (error as FirestoreErrorLike).message;
    if (typeof message === "string" && message.trim()) {
      return new Error(message);
    }
  }

  return new Error("Unexpected authentication error.");
}

function deriveLearnerName(email: string): string {
  const emailPrefix = email.split("@")[0] ?? "";
  if (!emailPrefix) {
    return "Learner";
  }

  const display = emailPrefix
    .split(/[._-]+/)
    .filter(Boolean)
    .map((chunk) => {
      const first = chunk[0] ?? "";
      return `${first.toUpperCase()}${chunk.slice(1)}`;
    })
    .join(" ")
    .trim();

  return display || "Learner";
}

function buildFallbackProfile(user: User): IUser {
  const email = normalizeEmail(user.email);
  const fallbackName =
    normalizeString(user.displayName) || deriveLearnerName(email);

  return {
    _id: user.uid,
    email,
    name: fallbackName,
    role: "learner",
    status: "active",
    themePreference: DEFAULT_THEME_PREFERENCE,
    chineseFontPreference: DEFAULT_CHINESE_FONT_PREFERENCE,
  };
}

function mapProfileDocument(user: User, value: unknown): IUser {
  const data = isRecord(value) ? value : {};
  const fallback = buildFallbackProfile(user);

  return {
    _id: user.uid,
    email: normalizeEmail(data.email) || fallback.email,
    name: normalizeString(data.name) || fallback.name,
    role: normalizeRole(data.role),
    status: normalizeStatus(data.status),
    managerStatus: normalizeManagerStatus(data.managerStatus),
    themePreference: normalizeThemePreference(data.themePreference),
    chineseFontPreference:
      data.chineseFontPreference === "simsun"
        ? "simsun"
        : DEFAULT_CHINESE_FONT_PREFERENCE,
    ...(normalizeString(data.createdAt)
      ? { createdAt: normalizeString(data.createdAt) }
      : {}),
    ...(normalizeString(data.updatedAt)
      ? { updatedAt: normalizeString(data.updatedAt) }
      : {}),
  };
}

function hasAdminClaim(claims: ParsedToken | null): boolean {
  if (!claims) {
    return false;
  }

  return claims.admin === true || claims.role === "admin";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<IUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [tokenClaims, setTokenClaims] = useState<ParsedToken | null>(null);

  useEffect(() => {
    let profileUnsubscribe: (() => void) | null = null;

    const authUnsubscribe = onAuthStateChanged(
      firebaseAuth,
      (nextUser) => {
        setFirebaseUser(nextUser);
        setError(null);

        if (profileUnsubscribe) {
          profileUnsubscribe();
          profileUnsubscribe = null;
        }

        if (!nextUser) {
          setProfile(null);
          setTokenClaims(null);
          setLoading(false);
          return;
        }

        // Authentication is resolved by onAuthStateChanged. Do not keep route
        // guards waiting for a separate Firestore profile read to complete.
        setLoading(false);

        const profileRef = doc(firestoreDb, "users", nextUser.uid);
        profileUnsubscribe = onSnapshot(
          profileRef,
          { includeMetadataChanges: true },
          (snapshot) => {
            if (snapshot.exists()) {
              setProfile(mapProfileDocument(nextUser, snapshot.data()));
            } else {
              setProfile(buildFallbackProfile(nextUser));
            }

          },
          (snapshotError) => {
            setError(normalizeError(snapshotError));
            setProfile(buildFallbackProfile(nextUser));
          },
        );
      },
      (authError) => {
        setError(normalizeError(authError));
        setLoading(false);
      },
    );

    return () => {
      authUnsubscribe();
      if (profileUnsubscribe) {
        profileUnsubscribe();
      }
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(firebaseAuth, (nextUser) => {
      if (!nextUser) {
        setTokenClaims(null);
        return;
      }

      void nextUser
        .getIdTokenResult()
        .then((result) => {
          setTokenClaims(result.claims);
        })
        .catch(() => {
          // Token claims are optional; auth state still works without them.
        });
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const refreshIdToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      if (!firebaseUser) {
        return null;
      }

      return firebaseUser.getIdToken(forceRefresh);
    },
    [firebaseUser],
  );

  const signOutUser = useCallback(async (): Promise<void> => {
    await signOut(firebaseAuth);
  }, []);

  const updateUserProfile = useCallback(
    async (patch: {
      name?: string;
      themePreference?: ThemePreference;
      chineseFontPreference?: ChineseFontPreference;
    }): Promise<void> => {
      const activeUser = firebaseAuth.currentUser;
      if (!activeUser) {
        throw new Error("You must be signed in to update profile.");
      }

      const fallback = buildFallbackProfile(activeUser);
      const resolvedProfile = profile ?? fallback;
      const email =
        normalizeEmail(resolvedProfile.email) ||
        normalizeEmail(activeUser.email);

      if (!email) {
        throw new Error("A valid user email is required.");
      }

      const nextName =
        normalizeString(patch.name) ||
        normalizeString(resolvedProfile.name) ||
        deriveLearnerName(email);

      const nextTheme = normalizeThemePreference(
        patch.themePreference ?? resolvedProfile.themePreference,
      );
      const nextChineseFont =
        patch.chineseFontPreference === "simsun"
          ? "simsun"
          : (patch.chineseFontPreference ??
            resolvedProfile.chineseFontPreference ??
            DEFAULT_CHINESE_FONT_PREFERENCE);

      const profileRef = doc(firestoreDb, "users", activeUser.uid);

      await setDoc(
        profileRef,
        {
          email,
          name: nextName,
          role: normalizeRole(resolvedProfile.role),
          status: normalizeStatus(resolvedProfile.status),
          themePreference: nextTheme,
          chineseFontPreference: nextChineseFont,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    },
    [profile],
  );

  const contextValue = useMemo<AuthContextValue>(() => {
    const isAuthenticated = Boolean(firebaseUser);
    const isAdmin = hasAdminClaim(tokenClaims) || profile?.role === "admin";

    return {
      firebaseUser,
      profile,
      loading,
      error,
      isAuthenticated,
      isAdmin,
      refreshIdToken,
      signOutUser,
      updateUserProfile,
    };
  }, [
    error,
    firebaseUser,
    loading,
    profile,
    refreshIdToken,
    signOutUser,
    tokenClaims,
    updateUserProfile,
  ]);

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  );
}

export function useAuthContext(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuthContext must be used inside AuthProvider.");
  }

  return context;
}
