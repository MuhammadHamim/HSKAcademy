import axios from "axios";
import type { AxiosInstance } from "axios";

/**
 * Creates an axios API client with:
 * - Base URL from env or passed param
 * - Cookie-based auth (withCredentials: true)
 * - JSON content-type header
 * - 401 → dispatches "auth:expired" event for logout
 */
export const createApiClient = (baseURL: string): AxiosInstance => {
  const client = axios.create({
    baseURL,
    withCredentials: true,
    headers: {
      "Content-Type": "application/json",
    },
  });

  // Response interceptor: handle auth expiry globally
  client.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
      if (
        axios.isAxiosError(error) &&
        error.response?.status === 401 &&
        typeof window !== "undefined"
      ) {
        window.dispatchEvent(new Event("auth:expired"));
      }
      return Promise.reject(error);
    },
  );

  return client;
};

export default createApiClient;
