import { create } from "zustand";
import type { IUser } from "@repo/types";

const ACCESS_TOKEN_KEYS = [
  "hsk_learner_access_token",
  "hsk_access_token",
  "accessToken",
] as const;
const USER_STORAGE_KEY = "hsk_learner_user";
const ACCESS_TOKEN_EXPIRY_SKEW_MS = 30_000;

function normalizeAccessToken(token: string | null | undefined): string {
  return (token ?? "").trim();
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const tokenSegments = token.split(".");
  if (tokenSegments.length < 2) {
    return null;
  }

  const payloadSegment = tokenSegments[1];
  if (!payloadSegment) {
    return null;
  }

  const paddedPayload = payloadSegment
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(payloadSegment.length / 4) * 4, "=");

  try {
    const rawPayload = atob(paddedPayload);
    const parsed = JSON.parse(rawPayload) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function resolveJwtIssuer(token: string): string {
  const payload = decodeJwtPayload(token);
  const issuer = payload?.iss;
  return typeof issuer === "string" ? issuer.trim() : "";
}

export function isAccessTokenActive(token: string | null | undefined): boolean {
  const normalizedToken = normalizeAccessToken(token);
  if (!normalizedToken) {
    return false;
  }

  const payload = decodeJwtPayload(normalizedToken);
  if (!payload) {
    return false;
  }

  const exp = payload.exp;
  if (typeof exp !== "number" || !Number.isFinite(exp) || exp <= 0) {
    return false;
  }

  return exp * 1000 - ACCESS_TOKEN_EXPIRY_SKEW_MS > Date.now();
}

export function isFirebaseAccessToken(
  token: string | null | undefined,
): boolean {
  const normalizedToken = normalizeAccessToken(token);
  if (!normalizedToken) {
    return false;
  }

  const issuer = resolveJwtIssuer(normalizedToken).toLowerCase();
  return issuer.includes("securetoken.google.com");
}

type LearnerAuthStore = {
  accessToken: string;
  user: IUser | null;
  setSession: (accessToken: string, user: IUser) => void;
  setAccessToken: (accessToken: string) => void;
  clearSession: () => void;
  setUser: (user: IUser) => void;
};

function readInitialAccessToken(): string {
  if (typeof window === "undefined") {
    return "";
  }

  for (const key of ACCESS_TOKEN_KEYS) {
    const token = normalizeAccessToken(window.localStorage.getItem(key));
    if (!token) {
      continue;
    }

    if (isAccessTokenActive(token)) {
      return token;
    }

    window.localStorage.removeItem(key);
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

  const normalizedToken = normalizeAccessToken(accessToken);

  for (const key of ACCESS_TOKEN_KEYS) {
    if (normalizedToken) {
      window.localStorage.setItem(key, normalizedToken);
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

export function updateLearnerStoredUser(
  patch: Partial<Pick<IUser, "themePreference" | "chineseFontPreference">>,
): void {
  const currentUser = useLearnerAuthStore.getState().user;
  if (!currentUser) {
    return;
  }

  useLearnerAuthStore.getState().setUser({
    ...currentUser,
    ...patch,
  });
}

export const useLearnerAuthStore = create<LearnerAuthStore>((set) => ({
  accessToken: readInitialAccessToken(),
  user: readInitialUser(),
  setSession: (accessToken, user) => {
    const normalizedToken = normalizeAccessToken(accessToken);
    persistAccessToken(normalizedToken);
    persistUser(user);
    set({ accessToken: normalizedToken, user });
  },
  setAccessToken: (accessToken) => {
    const normalizedToken = normalizeAccessToken(accessToken);
    persistAccessToken(normalizedToken);
    set({ accessToken: normalizedToken });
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
