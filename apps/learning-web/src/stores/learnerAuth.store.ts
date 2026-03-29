import { create } from "zustand";
import type { IUser } from "@repo/types";

const ACCESS_TOKEN_KEYS = [
  "hsk_learner_access_token",
  "hsk_access_token",
  "accessToken",
] as const;
const USER_STORAGE_KEY = "hsk_learner_user";

type LearnerAuthStore = {
  accessToken: string;
  user: IUser | null;
  setSession: (accessToken: string, user: IUser) => void;
  clearSession: () => void;
  setUser: (user: IUser) => void;
};

function readInitialAccessToken(): string {
  if (typeof window === "undefined") {
    return "";
  }

  for (const key of ACCESS_TOKEN_KEYS) {
    const token = window.localStorage.getItem(key);
    if (token && token.trim()) {
      return token;
    }
  }

  return "";
}

function readInitialUser(): IUser | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as IUser;
    if (!parsed || typeof parsed !== "object" || !parsed._id) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function persistAccessToken(accessToken: string): void {
  if (typeof window === "undefined") {
    return;
  }

  for (const key of ACCESS_TOKEN_KEYS) {
    if (accessToken) {
      window.localStorage.setItem(key, accessToken);
    } else {
      window.localStorage.removeItem(key);
    }
  }
}

function persistUser(user: IUser | null): void {
  if (typeof window === "undefined") {
    return;
  }

  if (!user) {
    window.localStorage.removeItem(USER_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export const useLearnerAuthStore = create<LearnerAuthStore>((set) => ({
  accessToken: readInitialAccessToken(),
  user: readInitialUser(),
  setSession: (accessToken, user) => {
    persistAccessToken(accessToken);
    persistUser(user);
    set({ accessToken, user });
  },
  clearSession: () => {
    persistAccessToken("");
    persistUser(null);
    set({ accessToken: "", user: null });
  },
  setUser: (user) => {
    persistUser(user);
    set({ user });
  },
}));
