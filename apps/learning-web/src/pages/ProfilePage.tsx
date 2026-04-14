import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import type { IProgressCourseSummary } from "@repo/types";
import { ProfileProgressPanel } from "@/features/profile/components/ProfileProgressPanel";
import { usePublishedCoursesQuery } from "@/features/course/queries/firestore-course.queries";
import { fetchFirestoreCourseProgressSummary } from "@/features/progress/services/firestore-progress.service";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";
import { SESSION_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export default function ProfilePage() {
  const accessToken = useLearnerAuthStore((state) => state.accessToken.trim());
  const storedUser = useLearnerAuthStore((state) => state.user);
  const isAuthenticated = isAccessTokenActive(accessToken);
  const authUserId = storedUser?._id ?? "";
  const [progressByCourseId, setProgressByCourseId] = useState<
    Record<string, IProgressCourseSummary | null>
  >({});
  const [isProgressPending, setIsProgressPending] = useState(false);

  const coursesQuery = usePublishedCoursesQuery({
    limit: 100,
    enabled: isAuthenticated,
    staleTimeMs: SESSION_QUERY_STALE_TIME_MS,
  });

  useEffect(() => {
    if (!authUserId) {
      setProgressByCourseId({});
      setIsProgressPending(false);
      return;
    }

    const courses = coursesQuery.data ?? [];
    if (courses.length === 0) {
      setProgressByCourseId({});
      setIsProgressPending(false);
      return;
    }

    let cancelled = false;
    setIsProgressPending(true);

    void Promise.all(
      courses.map(async (course) => {
        try {
          const summary = await fetchFirestoreCourseProgressSummary(
            course._id,
            authUserId,
          );
          return [course._id, summary] as const;
        } catch {
          return [course._id, null] as const;
        }
      }),
    )
      .then((entries) => {
        if (cancelled) {
          return;
        }

        const nextByCourseId: Record<string, IProgressCourseSummary | null> =
          {};
        for (const [courseId, summary] of entries) {
          nextByCourseId[courseId] = summary;
        }

        setProgressByCourseId(nextByCourseId);
        setIsProgressPending(false);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }

        setProgressByCourseId({});
        setIsProgressPending(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authUserId, coursesQuery.data]);

  const progressItems = useMemo(() => {
    return (coursesQuery.data ?? []).map((course) => {
      return {
        course,
        summary: progressByCourseId[course._id],
        loading: coursesQuery.isPending || isProgressPending,
      };
    });
  }, [
    coursesQuery.data,
    coursesQuery.isPending,
    isProgressPending,
    progressByCourseId,
  ]);

  if (!isAuthenticated) {
    return (
      <div className="grid gap-5">
        <article
          className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6"
          data-motion-item
        >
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

  const userName = storedUser?.name || "Learner";
  const userEmail = storedUser?.email || "";

  return (
    <div className="grid gap-5">
      <article
        className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm sm:p-6"
        data-motion-item
      >
        <h1 className="text-3xl font-black tracking-tight text-stone-900">
          {userName}
        </h1>
        <p className="mt-1 text-sm text-stone-600">{userEmail}</p>
      </article>

      {authUserId ? (
        <div data-motion-item>
          <ProfileProgressPanel courseProgress={progressItems} />
        </div>
      ) : (
        <div
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          data-motion-item
        >
          Preparing your synced profile...
        </div>
      )}
    </div>
  );
}
