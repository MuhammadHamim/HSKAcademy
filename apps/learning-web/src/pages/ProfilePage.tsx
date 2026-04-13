import { useMemo } from "react";
import { Link } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  fetchAuthMe,
  fetchCourseProgressSummary,
  useCoursesQuery,
} from "@repo/queries";
import { ProfileProgressPanel } from "@/features/profile/components/ProfileProgressPanel";
import { useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { SESSION_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

const PROFILE_COURSE_FIELDS =
  "_id,slug,titleEn,titleZh,level,isPublished,order";

export default function ProfilePage() {
  const accessToken = useLearnerAuthStore((state) => state.accessToken);
  const storedUser = useLearnerAuthStore((state) => state.user);
  const authScopeKey = storedUser?._id ?? "guest";

  const meQuery = useQuery({
    queryKey: ["learner-me", authScopeKey],
    queryFn: () => fetchAuthMe(accessToken),
    enabled: Boolean(accessToken),
    staleTime: SESSION_QUERY_STALE_TIME_MS,
  });

  const coursesQuery = useCoursesQuery(
    {
      sort: "order",
      isPublished: true,
      limit: 100,
      fields: PROFILE_COURSE_FIELDS,
    },
    {
      enabled: Boolean(accessToken),
      staleTime: SESSION_QUERY_STALE_TIME_MS,
    },
  );

  const progressQueries = useQueries({
    queries: (coursesQuery.data ?? []).map((course) => ({
      queryKey: ["profile-course-progress", course._id, authScopeKey],
      queryFn: () => fetchCourseProgressSummary(course._id, accessToken),
      enabled: Boolean(accessToken),
      staleTime: SESSION_QUERY_STALE_TIME_MS,
    })),
  });

  const progressItems = useMemo(() => {
    return (coursesQuery.data ?? []).map((course, index) => {
      const progressQuery = progressQueries[index];

      return {
        course,
        summary: progressQuery?.data,
        loading: progressQuery?.isLoading ?? false,
      };
    });
  }, [coursesQuery.data, progressQueries]);

  if (!accessToken) {
    return (
      <div className="grid gap-5">
        <article className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
          <h1 className="text-3xl font-black tracking-tight text-stone-900">
            Guest Profile
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            You can keep learning without login. Sign in when you want progress
            sync across devices and full profile analytics.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              to="/login"
              className="inline-flex h-9 items-center rounded-md border border-red-700 bg-red-600 px-3 text-xs font-semibold text-white transition hover:bg-red-700"
            >
              Login To Sync Progress
            </Link>
            <Link
              to="/courses"
              className="inline-flex h-9 items-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 transition hover:border-red-200 hover:text-red-700"
            >
              Continue Learning
            </Link>
          </div>
        </article>
      </div>
    );
  }

  const userName = meQuery.data?.name || storedUser?.name || "Learner";
  const userEmail = meQuery.data?.email || storedUser?.email || "";

  return (
    <div className="grid gap-5">
      <article className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
        <h1 className="text-3xl font-black tracking-tight text-stone-900">
          {userName}
        </h1>
        <p className="mt-1 text-sm text-stone-600">{userEmail}</p>
      </article>

      {meQuery.isError ? (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Could not load profile. Please refresh or sign in again.
        </div>
      ) : null}

      <ProfileProgressPanel courseProgress={progressItems} />
    </div>
  );
}
