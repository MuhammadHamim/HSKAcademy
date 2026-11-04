import { useEffect, useMemo, useState } from "react";
import type { IProgressCourseSummary } from "@repo/types";
import { ProfileProgressPanel } from "@/features/profile/components/ProfileProgressPanel";
import { usePublishedCoursesQuery } from "@/features/course/queries/firestore-course.queries";
import { fetchFirestoreCourseProgressSummary } from "@/features/progress/services/firestore-progress.service";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";
import { SESSION_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

export default function ProfileProgressPage() {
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
        if (cancelled) return;

        const nextByCourseId: Record<string, IProgressCourseSummary | null> =
          {};
        for (const [courseId, summary] of entries) {
          nextByCourseId[courseId] = summary;
        }

        setProgressByCourseId(nextByCourseId);
        setIsProgressPending(false);
      })
      .catch(() => {
        if (cancelled) return;
        setProgressByCourseId({});
        setIsProgressPending(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authUserId, coursesQuery.data]);

  const progressItems = useMemo(
    () =>
      (coursesQuery.data ?? []).map((course) => ({
        course,
        summary: progressByCourseId[course._id],
        loading: coursesQuery.isPending || isProgressPending,
      })),
    [
      coursesQuery.data,
      coursesQuery.isPending,
      isProgressPending,
      progressByCourseId,
    ],
  );

  if (!authUserId) {
    return (
      <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
        Preparing your synced profile...
      </div>
    );
  }

  return <ProfileProgressPanel courseProgress={progressItems} />;
}
