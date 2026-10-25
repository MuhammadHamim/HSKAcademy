import { ArrowRight, BookOpen, Clock3, Flame, RotateCcw, Target } from "lucide-react";
import { Link } from "react-router";
import type { ICourse, ILesson } from "@repo/types";

export function StudyQueuePanel({
  course,
  lesson,
  dueCount,
  missedCount,
  completedLessons,
  totalLessons,
  incompleteSections,
  savedCount,
  attempts,
  accuracy,
}: {
  course: ICourse;
  lesson: ILesson;
  dueCount: number;
  missedCount: number;
  completedLessons: number;
  totalLessons: number;
  incompleteSections: number;
  savedCount: number;
  attempts: number;
  accuracy: number | null;
}) {
  const progress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const actions = [
    { label: "Review due words", value: dueCount, icon: RotateCcw },
    { label: "Retry missed practice", value: missedCount, icon: BookOpen },
    { label: "Continue lesson sections", value: incompleteSections, icon: BookOpen },
    { label: "Saved words", value: savedCount, icon: Flame },
  ];
  const estimatedMinutes = Math.max(2, Math.min(15, dueCount + missedCount * 2 + Math.min(5, incompleteSections) + 2));

  return (
    <aside className="grid content-start gap-4 lg:sticky lg:top-5">
      <section className="rounded-3xl border border-border bg-card p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">Your study queue</p>
        <h2 className="mt-2 text-xl font-black tracking-tight text-foreground">A little Chinese, every day</h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><Clock3 size={15} aria-hidden /> About {estimatedMinutes} minutes</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-muted/50 p-2.5"><p className="text-[10px] font-bold uppercase text-muted-foreground">Attempts</p><p className="mt-1 text-lg font-black text-foreground">{attempts}</p></div>
          <div className="rounded-xl bg-muted/50 p-2.5"><p className="text-[10px] font-bold uppercase text-muted-foreground">Accuracy</p><p className="mt-1 text-lg font-black text-foreground">{accuracy === null ? "—" : `${accuracy}%`}</p></div>
          <div className="rounded-xl bg-muted/50 p-2.5"><p className="text-[10px] font-bold uppercase text-muted-foreground">Mistakes</p><p className="mt-1 text-lg font-black text-foreground">{missedCount}</p></div>
        </div>
        <div className="mt-4 grid gap-1.5">
          {actions.map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5 text-sm">
              <Icon size={16} className="text-muted-foreground" aria-hidden />
              <span className="flex-1 text-foreground">{label}</span>
              <strong className="text-foreground">{value}</strong>
            </div>
          ))}
        </div>
        <Link to={`/course/${course.slug}/lesson/${lesson.order}`} className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800">
          Continue {course.titleEn} <ArrowRight size={16} aria-hidden />
        </Link>
        <Link to="/vocab-gym" className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-foreground transition hover:bg-muted">
          <Target size={15} aria-hidden /> Open Vocab Gym
        </Link>
      </section>

      <section className="rounded-3xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Your HSK journey</p>
            <h2 className="mt-1 font-bold text-foreground">{course.titleEn}</h2>
          </div>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-bold text-foreground">{progress}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Course lesson completion">
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{completedLessons} of {totalLessons} lessons completed</p>
      </section>
    </aside>
  );
}
