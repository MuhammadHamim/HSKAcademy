import { create } from "zustand";

function normalizeToken(token: string): string {
  const trimmed = token.trim();
  return trimmed;
}

type AdminAuthState = {
  accessToken: string;
  setAccessToken: (token: string) => void;
  clear: () => void;
};

const initialToken =
  typeof window !== "undefined"
    ? normalizeToken(window.localStorage.getItem("hsk-admin-token") ?? "")
    : "";

export const useAdminAuthStore = create<AdminAuthState>((set) => ({
  accessToken: initialToken,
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
  clear: () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("hsk-admin-token");
    }
    set({ accessToken: "" });
  },
}));
