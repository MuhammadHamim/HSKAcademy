import { Link, NavLink, Outlet } from "react-router";
import {
  isAccessTokenActive,
  useLearnerAuthStore,
} from "@/stores/learnerAuth.store";
import { ChartNoAxesCombined, NotebookPen } from "lucide-react";

export default function ProfilePage() {
  const accessToken = useLearnerAuthStore((state) => state.accessToken.trim());
  const storedUser = useLearnerAuthStore((state) => state.user);
  const isAuthenticated = isAccessTokenActive(accessToken);

  if (!isAuthenticated) {
    return (
      <div className="mx-auto grid w-full min-w-0 max-w-none gap-5 sm:gap-6">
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
    <div className="mx-auto grid w-full min-w-0 max-w-none gap-5 sm:gap-6">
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

      <nav
        aria-label="Profile sections"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-border/70 bg-card p-2 shadow-sm"
      >
        <NavLink
          to="/profile/progress"
          className={({ isActive }) =>
            `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition ${
              isActive
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`
          }
        >
          <ChartNoAxesCombined size={17} />
          Progress
        </NavLink>
        <NavLink
          to="/profile/notes"
          className={({ isActive }) =>
            `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition ${
              isActive
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`
          }
        >
          <NotebookPen size={17} />
          Notes
        </NavLink>
      </nav>

      <div data-motion-item>
        <Outlet />
      </div>
    </div>
  );
}
