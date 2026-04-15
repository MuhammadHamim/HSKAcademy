import axios from "axios";
import type { AxiosInstance, AxiosRequestConfig } from "axios";

const AUTH_EXPIRED_EVENT = "auth:expired";
const AUTH_TOKEN_REFRESHED_EVENT = "auth:token-refreshed";
const AUTH_ROLE_HEADER = "X-Auth-Role";
const PROACTIVE_REFRESH_SKEW_MS = 60_000;
const PROACTIVE_REFRESH_RETRY_DELAY_MS = 30_000;
const MAX_TIMER_DELAY_MS = 2_147_483_647;
const ACCESS_TOKEN_STORAGE_KEYS = [
  "hsk-admin-token",
  "hsk_learner_access_token",
  "hsk_access_token",
  "accessToken",
] as const;

const REFRESH_PATH_PATTERN = /\/auth\/refresh(?:\/)?$/i;
const PUBLIC_AUTH_PATH_PATTERN =
  /\/auth\/(?:admin\/login|learner\/login|login|register|forgot-password|reset-password)(?:\/)?$/i;

type RetryableRequestConfig = AxiosRequestConfig & {
  _retry?: boolean;
  _skipAuthRefresh?: boolean;
};

type AuthRole = "admin" | "learner";

type RefreshEnvelope = {
  data?: {
    accessToken?: string;
  };
};

let latestAccessToken: string | undefined;
let latestAuthRole: AuthRole | undefined;

function normalizeAuthRole(role: unknown): AuthRole | undefined {
  if (role === "admin" || role === "learner") {
    return role;
  }

  return undefined;
}

function decodeJwtPayload(token: string): Record<string, unknown> | undefined {
  const normalizedToken = normalizeAccessToken(token);
  if (!normalizedToken) {
    return undefined;
  }

  const segments = normalizedToken.split(".");
  if (segments.length < 2) {
    return undefined;
  }

  const payloadSegmentRaw = segments[1];
  if (!payloadSegmentRaw) {
    return undefined;
  }

  const payloadSegment = payloadSegmentRaw
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(payloadSegmentRaw.length / 4) * 4, "=");

  if (typeof atob !== "function") {
    return undefined;
  }

  try {
    const rawPayload = atob(payloadSegment);
    const parsed = JSON.parse(rawPayload) as unknown;

    if (!parsed || typeof parsed !== "object") {
      return undefined;
    }

    return parsed as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function extractRoleFromAccessToken(token: string): AuthRole | undefined {
  const payload = decodeJwtPayload(token);
  return normalizeAuthRole(payload?.role);
}

function isFirebaseTokenPayload(payload: Record<string, unknown>): boolean {
  const issuer = payload.iss;
  if (typeof issuer === "string" && issuer.includes("securetoken.google.com")) {
    return true;
  }

  return typeof payload.firebase === "object" && payload.firebase !== null;
}

function isFirebaseAccessToken(token: string | undefined): boolean {
  const normalizedToken = normalizeAccessToken(token);
  if (!normalizedToken) {
    return false;
  }

  const payload = decodeJwtPayload(normalizedToken);
  if (!payload) {
    return false;
  }

  return isFirebaseTokenPayload(payload);
}

function extractExpiresAtFromAccessToken(token: string): number | undefined {
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return undefined;
  }

  const exp = payload.exp;
  if (typeof exp !== "number" || !Number.isFinite(exp) || exp <= 0) {
    return undefined;
  }

  return exp * 1000;
}

function normalizeAccessToken(token: unknown): string | undefined {
  if (typeof token !== "string") {
    return undefined;
  }

  const normalizedToken = token.trim();
  return normalizedToken || undefined;
}

function rememberAccessToken(token: string | undefined): void {
  const normalizedToken = normalizeAccessToken(token);
  latestAccessToken = normalizedToken;

  if (!normalizedToken) {
    latestAuthRole = undefined;
    return;
  }

  const role = extractRoleFromAccessToken(normalizedToken);
  if (role) {
    latestAuthRole = role;
  }
}

function readAccessTokenFromStorage(): string | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  for (const key of ACCESS_TOKEN_STORAGE_KEYS) {
    const token = normalizeAccessToken(window.localStorage.getItem(key));
    if (token) {
      return token;
    }
  }

  return undefined;
}

function clearAccessTokensFromStorage(): void {
  if (typeof window === "undefined") {
    return;
  }

  for (const key of ACCESS_TOKEN_STORAGE_KEYS) {
    window.localStorage.removeItem(key);
  }
}

function getCurrentAccessToken(): string | undefined {
  const storageToken = readAccessTokenFromStorage();
  if (!storageToken) {
    rememberAccessToken(undefined);
    return undefined;
  }

  if (latestAccessToken !== storageToken) {
    rememberAccessToken(storageToken);
  }

  return storageToken;
}

function resolveRequestAccessToken(
  config: AxiosRequestConfig,
): string | undefined {
  const authorization = readAuthorizationHeader(config);
  if (typeof authorization === "string") {
    const bearerToken = extractBearerToken(authorization);
    if (bearerToken) {
      return bearerToken;
    }
  }

  return getCurrentAccessToken();
}

function getRequestPath(config?: AxiosRequestConfig): string | undefined {
  const requestUrl = config?.url;
  if (typeof requestUrl !== "string" || requestUrl.trim().length === 0) {
    return undefined;
  }

  try {
    const parsed = new URL(requestUrl, "http://localhost");
    return parsed.pathname;
  } catch {
    const [path] = requestUrl.split("?");
    return path;
  }
}

function isPublicAuthRequest(config?: AxiosRequestConfig): boolean {
  const path = getRequestPath(config);
  return typeof path === "string" && PUBLIC_AUTH_PATH_PATTERN.test(path);
}

function extractBearerToken(headerValue: string): string | undefined {
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  if (!match) {
    return undefined;
  }

  return normalizeAccessToken(match[1]);
}

function extractRoleFromAuthorizationHeader(
  headerValue: string | undefined,
): AuthRole | undefined {
  if (typeof headerValue !== "string") {
    return undefined;
  }

  const token = extractBearerToken(headerValue);
  if (!token) {
    return undefined;
  }

  return extractRoleFromAccessToken(token);
}

function dispatchAuthExpired(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
}

function dispatchTokenRefreshed(accessToken: string): void {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent(AUTH_TOKEN_REFRESHED_EVENT, {
      detail: { accessToken },
    }),
  );
}

function extractAccessToken(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }

  const token = (payload as RefreshEnvelope).data?.accessToken;
  if (typeof token !== "string") {
    return undefined;
  }

  const normalizedToken = token.trim();
  return normalizedToken || undefined;
}

function isRefreshRequest(config?: AxiosRequestConfig): boolean {
  const path = getRequestPath(config);
  return typeof path === "string" && REFRESH_PATH_PATTERN.test(path);
}

function readAuthorizationHeader(
  config: AxiosRequestConfig,
): string | undefined {
  const { headers } = config;
  if (!headers) {
    return undefined;
  }

  if (typeof (headers as { get?: unknown }).get === "function") {
    const axiosHeaders = headers as {
      get: (name: string) => unknown;
    };
    const value =
      axiosHeaders.get("Authorization") ?? axiosHeaders.get("authorization");

    return typeof value === "string" ? value : undefined;
  }

  const rawHeaders = headers as Record<string, unknown>;
  const value = rawHeaders.Authorization ?? rawHeaders.authorization;
  return typeof value === "string" ? value : undefined;
}

function writeAuthorizationHeader(
  config: AxiosRequestConfig,
  accessToken: string,
): void {
  const bearerToken = `Bearer ${accessToken}`;

  if (!config.headers) {
    config.headers = {
      Authorization: bearerToken,
    };
    return;
  }

  if (typeof (config.headers as { set?: unknown }).set === "function") {
    const axiosHeaders = config.headers as {
      set: (name: string, value: string) => void;
    };
    axiosHeaders.set("Authorization", bearerToken);
    return;
  }

  (config.headers as Record<string, unknown>).Authorization = bearerToken;
}

function shouldAttemptRefresh(config: RetryableRequestConfig): boolean {
  if (config._skipAuthRefresh || config._retry) {
    return false;
  }

  const requestToken = resolveRequestAccessToken(config);
  if (requestToken && isFirebaseAccessToken(requestToken)) {
    return false;
  }

  if (isRefreshRequest(config) || isPublicAuthRequest(config)) {
    return false;
  }

  const authorization = readAuthorizationHeader(config);
  if (typeof authorization === "string" && authorization.trim().length > 0) {
    return true;
  }

  return Boolean(getCurrentAccessToken());
}

function shouldDispatchExpired(config: RetryableRequestConfig): boolean {
  const requestToken = resolveRequestAccessToken(config);
  if (requestToken && isFirebaseAccessToken(requestToken)) {
    return false;
  }

  if (isPublicAuthRequest(config)) {
    return false;
  }

  const authorization = readAuthorizationHeader(config);
  if (typeof authorization === "string" && authorization.trim().length > 0) {
    return true;
  }

  return Boolean(getCurrentAccessToken());
}

function isTerminalRefreshFailure(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }

  const status = error.response?.status;
  return status === 401 || status === 403 || status === 404;
}

/**
 * Creates an axios API client with:
 * - Base URL from env or passed param
 * - Cookie-based auth (withCredentials: true)
 * - JSON content-type header
 * - 401 on authenticated requests → refresh + retry
 */
export const createApiClient = (baseURL: string): AxiosInstance => {
  const client = axios.create({
    baseURL,
    withCredentials: true,
    headers: {
      "Content-Type": "application/json",
    },
  });

  let refreshInFlight: Promise<string> | null = null;
  let proactiveRefreshTimerId: ReturnType<typeof window.setTimeout> | null =
    null;

  const clearProactiveRefreshTimer = () => {
    if (typeof window === "undefined") {
      return;
    }

    if (proactiveRefreshTimerId !== null) {
      window.clearTimeout(proactiveRefreshTimerId);
      proactiveRefreshTimerId = null;
    }
  };

  const syncSessionAccessToken = (token: string | undefined) => {
    const normalizedToken = normalizeAccessToken(token);
    rememberAccessToken(normalizedToken);

    if (!normalizedToken) {
      clearAccessTokensFromStorage();
    }

    scheduleProactiveRefresh(normalizedToken);
  };

  const resolveRefreshRoleHint = (
    config?: AxiosRequestConfig,
    fallbackToken?: string,
  ): AuthRole | undefined => {
    const roleFromHeader = extractRoleFromAuthorizationHeader(
      config ? readAuthorizationHeader(config) : undefined,
    );
    if (roleFromHeader) {
      return roleFromHeader;
    }

    if (fallbackToken) {
      const roleFromToken = extractRoleFromAccessToken(fallbackToken);
      if (roleFromToken) {
        return roleFromToken;
      }
    }

    if (latestAuthRole) {
      return latestAuthRole;
    }

    const currentToken = getCurrentAccessToken();
    if (!currentToken) {
      return undefined;
    }

    return extractRoleFromAccessToken(currentToken);
  };

  const requestAccessTokenRefresh = async (
    roleHint?: AuthRole,
  ): Promise<string> => {
    if (!refreshInFlight) {
      const refreshConfig: RetryableRequestConfig = {
        _skipAuthRefresh: true,
        headers: roleHint
          ? {
              [AUTH_ROLE_HEADER]: roleHint,
            }
          : undefined,
      };

      refreshInFlight = client
        .post("/auth/refresh", {}, refreshConfig)
        .then((response) => {
          const accessToken = extractAccessToken(response.data);
          if (!accessToken) {
            throw new Error("Refresh endpoint returned no access token");
          }

          syncSessionAccessToken(accessToken);

          return accessToken;
        })
        .finally(() => {
          refreshInFlight = null;
        });
    }

    return refreshInFlight;
  };

  const runProactiveRefresh = async () => {
    const currentAccessToken = getCurrentAccessToken();
    if (!currentAccessToken) {
      clearProactiveRefreshTimer();
      return;
    }

    // Firebase ID tokens are rotated by the Firebase SDK, not /auth/refresh.
    if (isFirebaseAccessToken(currentAccessToken)) {
      clearProactiveRefreshTimer();
      return;
    }

    const roleHint = resolveRefreshRoleHint(undefined, currentAccessToken);

    try {
      const refreshedAccessToken = await requestAccessTokenRefresh(roleHint);
      dispatchTokenRefreshed(refreshedAccessToken);
    } catch (refreshError) {
      if (isTerminalRefreshFailure(refreshError)) {
        syncSessionAccessToken(undefined);
        dispatchAuthExpired();
        return;
      }

      clearProactiveRefreshTimer();
      if (typeof window !== "undefined") {
        proactiveRefreshTimerId = window.setTimeout(() => {
          void runProactiveRefresh();
        }, PROACTIVE_REFRESH_RETRY_DELAY_MS);
      }
    }
  };

  const scheduleProactiveRefresh = (token: string | undefined) => {
    clearProactiveRefreshTimer();

    if (typeof window === "undefined") {
      return;
    }

    const normalizedToken = normalizeAccessToken(token);
    if (!normalizedToken) {
      return;
    }

    // Do not schedule legacy refresh for Firebase-managed sessions.
    if (isFirebaseAccessToken(normalizedToken)) {
      return;
    }

    const expiresAtMs = extractExpiresAtFromAccessToken(normalizedToken);
    if (!expiresAtMs) {
      return;
    }

    const refreshInMs = expiresAtMs - Date.now() - PROACTIVE_REFRESH_SKEW_MS;

    if (refreshInMs <= 0) {
      void runProactiveRefresh();
      return;
    }

    proactiveRefreshTimerId = window.setTimeout(
      () => {
        void runProactiveRefresh();
      },
      Math.min(refreshInMs, MAX_TIMER_DELAY_MS),
    );
  };

  syncSessionAccessToken(getCurrentAccessToken());

  client.interceptors.request.use((requestConfig) => {
    const normalizedConfig = requestConfig as RetryableRequestConfig;

    if (
      normalizedConfig._skipAuthRefresh ||
      isRefreshRequest(normalizedConfig) ||
      isPublicAuthRequest(normalizedConfig)
    ) {
      return requestConfig;
    }

    const existingAuthorization = readAuthorizationHeader(normalizedConfig);
    if (
      typeof existingAuthorization === "string" &&
      existingAuthorization.trim().length > 0
    ) {
      const tokenFromHeader = extractBearerToken(existingAuthorization);
      if (tokenFromHeader) {
        syncSessionAccessToken(tokenFromHeader);
      }
      return requestConfig;
    }

    const accessToken = getCurrentAccessToken();
    if (accessToken) {
      writeAuthorizationHeader(normalizedConfig, accessToken);
      syncSessionAccessToken(accessToken);
    }

    return requestConfig;
  });

  // Response interceptor: refresh expired access tokens once and retry request.
  client.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (!axios.isAxiosError(error) || error.response?.status !== 401) {
        return Promise.reject(error);
      }

      const originalRequest = error.config as
        | RetryableRequestConfig
        | undefined;
      if (!originalRequest) {
        return Promise.reject(error);
      }

      if (!shouldAttemptRefresh(originalRequest)) {
        if (
          isRefreshRequest(originalRequest) ||
          shouldDispatchExpired(originalRequest)
        ) {
          syncSessionAccessToken(undefined);
          dispatchAuthExpired();
        }

        return Promise.reject(error);
      }

      if (!readAuthorizationHeader(originalRequest)) {
        const accessToken = getCurrentAccessToken();
        if (accessToken) {
          writeAuthorizationHeader(originalRequest, accessToken);
        }
      }

      originalRequest._retry = true;

      const roleHint = resolveRefreshRoleHint(originalRequest);

      try {
        const refreshedAccessToken = await requestAccessTokenRefresh(roleHint);
        writeAuthorizationHeader(originalRequest, refreshedAccessToken);
        dispatchTokenRefreshed(refreshedAccessToken);

        return client.request(originalRequest);
      } catch (refreshError) {
        if (isTerminalRefreshFailure(refreshError)) {
          syncSessionAccessToken(undefined);
          dispatchAuthExpired();
        }

        return Promise.reject(error);
      }
    },
  );

  return client;
};

export default createApiClient;
