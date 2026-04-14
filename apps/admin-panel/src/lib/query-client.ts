import { QueryClient } from "@tanstack/react-query";

const DEFAULT_QUERY_STALE_TIME_MS = 60_000;
const DEFAULT_QUERY_GC_TIME_MS = 15 * 60_000;

function getStatusCodeFromError(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof (error as { response?: unknown }).response === "object" &&
    (error as { response?: unknown }).response !== null &&
    "status" in
      ((error as { response?: { status?: unknown } }).response as {
        status?: unknown;
      })
  ) {
    const status = (
      (error as { response?: { status?: unknown } }).response as {
        status?: unknown;
      }
    ).status;
    return typeof status === "number" ? status : undefined;
  }

  return undefined;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: DEFAULT_QUERY_STALE_TIME_MS,
      gcTime: DEFAULT_QUERY_GC_TIME_MS,
      retry: (failureCount, error) => {
        const status = getStatusCodeFromError(error);
        if (status !== undefined && status >= 400 && status < 500) {
          return false;
        }

        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});
