import { createHskQueryClient } from "@repo/queries";
import { SESSION_QUERY_GC_TIME_MS } from "@/lib/queryStaleTimes";

export const queryClient = createHskQueryClient();

queryClient.setDefaultOptions({
  queries: {
    ...(queryClient.getDefaultOptions().queries ?? {}),
    gcTime: SESSION_QUERY_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnReconnect: false,
  },
});
