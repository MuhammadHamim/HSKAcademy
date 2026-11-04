import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import type { IProgressCourseSummary } from "@repo/types";
import { ProfileProgressPanel } from "@/features/profile/components/ProfileProgressPanel";
import { ProfileNotesPanel } from "@/features/profile/components/ProfileNotesPanel";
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
      <div className="mx-auto grid w-full min-w-0 max-w-6xl gap-5 sm:gap-6">
        <article
          className="relative min-w-0 overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/10 via-card to-card p-5 shadow-sm sm:p-8"
          data-motion-item
        >
          <div className="absolute -right-8 -top-16 size-56 rounded-full bg-primary/10 blur-3xl" />
          <h1 className="relative text-2xl font-black tracking-tight sm:text-3xl">
            Guest Profile
          </h1>
          <p className="relative mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            You can keep learning without login. Sign in when you want progress
            sync across devices and full profile analytics.
          </p>

          <div className="relative mt-5 flex flex-wrap gap-2">
            <Link
              to="/login"
              className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90"
            >
              Login To Sync Progress
            </Link>
            <Link
              to="/courses"
              className="inline-flex h-10 items-center rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-accent"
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
    <div className="mx-auto grid w-full min-w-0 max-w-6xl gap-5 sm:gap-6">
      <article
        className="relative min-w-0 overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-primary/10 via-card to-card p-5 shadow-sm sm:p-8"
        data-motion-item
      >
        <div className="absolute -right-8 -top-16 size-56 rounded-full bg-primary/10 blur-3xl" />
        <div className="relative flex min-w-0 items-start gap-3 sm:gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            {userName.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              Learner profile
            </p>
            <h1 className="mt-1 break-words text-2xl font-black tracking-tight sm:text-3xl">
              {userName}
            </h1>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              {userEmail}
            </p>
          </div>
        </div>
      </article>

      {authUserId ? (
        <div data-motion-item>
          <ProfileProgressPanel courseProgress={progressItems} />
        </div>
      ) : (
        <div
          className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100"
          data-motion-item
        >
          Preparing your synced profile...
        </div>
      )}
      <ProfileNotesPanel />
    </div>
  );
}
