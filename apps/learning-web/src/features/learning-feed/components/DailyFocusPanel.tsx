import { ArrowDown, Target } from "lucide-react";
import { useState } from "react";
import { readDailyReviewGoal, saveDailyReviewGoal } from "../utils/daily-focus";

const DAILY_GOALS = [5, 10, 15, 20];

export function DailyFocusPanel({
  reviewedCount,
  onStart,
}: {
  reviewedCount: number;
  onStart: () => void;
}) {
  const [goal, setGoal] = useState(readDailyReviewGoal);
  const progress = Math.min(100, Math.round((reviewedCount / goal) * 100));

  const chooseGoal = (nextGoal: number) => {
    setGoal(nextGoal);
    saveDailyReviewGoal(nextGoal);
  };

  return (
    <section className="rounded-lg border border-primary/25 bg-primary/5 p-3 shadow-sm sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground"><Target size={18} aria-hidden /></span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-primary">Daily focus</p>
            <h2 className="mt-1 text-lg font-black text-foreground">Review {goal} words today</h2>
            <p className="text-sm text-muted-foreground">{reviewedCount} reviewed so far · progress counts cards you rate</p>
          </div>
        </div>
        <button type="button" onClick={onStart} className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground transition hover:opacity-90">
          Focus now <ArrowDown size={15} aria-hidden />
        </button>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-emerald-900/10 dark:bg-emerald-100/10" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(reviewedCount, goal)} aria-label="Daily flashcard review goal">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold text-muted-foreground">Set goal:</span>
        {DAILY_GOALS.map((value) => (
          <button key={value} type="button" aria-pressed={goal === value} onClick={() => chooseGoal(value)} className="min-h-8 rounded-md border border-border bg-card px-3 text-xs font-semibold text-muted-foreground transition hover:border-primary hover:text-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
            {value} words
          </button>
        ))}
      </div>
    </section>
  );
}
