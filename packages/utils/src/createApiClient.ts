import axios from "axios";
import type { AxiosInstance, AxiosRequestConfig } from "axios";

const AUTH_EXPIRED_EVENT = "auth:expired";
const AUTH_TOKEN_REFRESHED_EVENT = "auth:token-refreshed";

type RetryableRequestConfig = AxiosRequestConfig & {
  _retry?: boolean;
  _skipAuthRefresh?: boolean;
};

type RefreshEnvelope = {
  data?: {
    accessToken?: string;
  };
};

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
  const requestUrl = config?.url;
  return (
    typeof requestUrl === "string" &&
    /\/auth\/refresh(?:\?|$)/i.test(requestUrl)
  );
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

  if (isRefreshRequest(config)) {
    return false;
  }

  const authorization = readAuthorizationHeader(config);
  return typeof authorization === "string" && authorization.trim().length > 0;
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

  const requestAccessTokenRefresh = async (): Promise<string> => {
    if (!refreshInFlight) {
      const refreshConfig: RetryableRequestConfig = {
        _skipAuthRefresh: true,
      };

      refreshInFlight = client
        .post("/auth/refresh", {}, refreshConfig)
        .then((response) => {
          const accessToken = extractAccessToken(response.data);
          if (!accessToken) {
            throw new Error("Refresh endpoint returned no access token");
          }

          return accessToken;
        })
        .finally(() => {
          refreshInFlight = null;
        });
    }

    return refreshInFlight;
  };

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
        if (isRefreshRequest(originalRequest)) {
          dispatchAuthExpired();
        }

        return Promise.reject(error);
      }

      originalRequest._retry = true;

      try {
        const refreshedAccessToken = await requestAccessTokenRefresh();
        writeAuthorizationHeader(originalRequest, refreshedAccessToken);
        dispatchTokenRefreshed(refreshedAccessToken);

        return client.request(originalRequest);
      } catch {
        dispatchAuthExpired();
        return Promise.reject(error);
      }
    },
  );

  return client;
};

export default createApiClient;
