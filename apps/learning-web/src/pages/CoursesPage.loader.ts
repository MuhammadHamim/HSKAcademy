import { coursesQueryOptions } from "@repo/queries";
import { queryClient } from "@/lib/query-client";

export async function coursesLoader() {
  const courses = await queryClient.ensureQueryData(
    coursesQueryOptions({ sort: "order" }),
  );
  return { courses };
}
