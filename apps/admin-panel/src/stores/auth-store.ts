import { create } from "zustand";

function normalizeToken(token: string): string {
  const trimmed = token.trim();
  return trimmed;
}

type AdminAuthState = {
  accessToken: string;
  accessLevel: "admin" | "manager" | "learner" | null;
  setAccessToken: (token: string) => void;
  setAccessLevel: (accessLevel: "admin" | "manager" | "learner" | null) => void;
  clear: () => void;
};

const initialToken =
  typeof window !== "undefined"
    ? normalizeToken(window.localStorage.getItem("hsk-admin-token") ?? "")
    : "";

export const useAdminAuthStore = create<AdminAuthState>((set) => ({
  accessToken: initialToken,
  accessLevel: null,
  setAccessToken: (token) => {
    const normalizedToken = normalizeToken(token);

    if (typeof window !== "undefined") {
      if (normalizedToken) {
        window.localStorage.setItem("hsk-admin-token", normalizedToken);
      } else {
        window.localStorage.removeItem("hsk-admin-token");
      }
    }
    set({ accessToken: normalizedToken });
  },
  setAccessLevel: (accessLevel) => set({ accessLevel }),
  clear: () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("hsk-admin-token");
    }
    set({ accessToken: "", accessLevel: null });
  },
}));
