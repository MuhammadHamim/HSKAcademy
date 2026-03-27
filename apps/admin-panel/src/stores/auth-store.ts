import { create } from "zustand";

type AdminAuthState = {
  accessToken: string;
  setAccessToken: (token: string) => void;
  clear: () => void;
};

const initialToken =
  typeof window !== "undefined"
    ? (window.localStorage.getItem("hsk-admin-token") ?? "")
    : "";

export const useAdminAuthStore = create<AdminAuthState>((set) => ({
  accessToken: initialToken,
  setAccessToken: (token) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("hsk-admin-token", token);
    }
    set({ accessToken: token });
  },
  clear: () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("hsk-admin-token");
    }
    set({ accessToken: "" });
  },
}));
