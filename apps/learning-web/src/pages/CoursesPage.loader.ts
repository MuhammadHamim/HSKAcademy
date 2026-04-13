import { coursesQueryOptions } from "@repo/queries";
import { queryClient } from "@/lib/query-client";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export async function coursesLoader() {
  const courses = await queryClient.ensureQueryData({
    ...coursesQueryOptions({
      sort: "order",
      isPublished: true,
      pagination: "cursor",
    }),
    staleTime: CATALOG_QUERY_STALE_TIME_MS,
  });
  return { courses };
}
