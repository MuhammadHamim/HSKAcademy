import { createHskQueryClient } from "@repo/queries";
import {
  SESSION_QUERY_GC_TIME_MS,
  SESSION_QUERY_STALE_TIME_MS,
} from "@/lib/queryStaleTimes";

export const queryClient = createHskQueryClient();

queryClient.setDefaultOptions({
  queries: {
    ...(queryClient.getDefaultOptions().queries ?? {}),
    staleTime: SESSION_QUERY_STALE_TIME_MS,
    gcTime: SESSION_QUERY_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnReconnect: false,
  },
});
