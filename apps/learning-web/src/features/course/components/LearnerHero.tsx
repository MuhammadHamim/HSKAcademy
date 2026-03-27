import { Link } from "react-router";

type LearnerHeroProps = {
  courseCount: number;
  featuredCourseSlug?: string;
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function LearnerHero({
  courseCount,
  featuredCourseSlug,
}: LearnerHeroProps) {
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  return (
    <section className="grid gap-4 rounded-md border border-orange-200/70 bg-gradient-to-br from-amber-100 via-orange-100 to-rose-100 p-5 shadow-sm md:grid-cols-[minmax(0,1fr)_220px] md:p-6">
      <div>
        <span className="inline-flex rounded-md border border-white/70 bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-rose-700">
          Daily Study Plan
        </span>
        <h1 className="mt-3 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
          {getGreeting()}. Ready to continue your HSK journey?
        </h1>
        <p className="mt-2 text-sm text-stone-700">
          {dateLabel} | Stay consistent with one focused lesson today.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Link
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-red-700 bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-red-700 active:translate-y-0.5"
            to={
              featuredCourseSlug ? `/course/${featuredCourseSlug}` : "/courses"
            }
          >
            Start Learning
          </Link>
          <Link
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 active:translate-y-0.5"
            to="/courses"
          >
            Browse Courses
          </Link>
        </div>
      </div>

      <div className="grid content-center gap-1 rounded-md border border-white/70 bg-white/75 p-4 text-center shadow-sm">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">
          Active Tracks
        </span>
        <strong className="text-4xl font-black text-red-700">
          {courseCount}
        </strong>
        <p className="text-xs text-stone-600">
          Choose a course and continue where you left off.
        </p>
      </div>
    </section>
  );
}
