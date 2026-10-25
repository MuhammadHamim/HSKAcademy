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
    <section className="rounded-2xl border border-emerald-900/10 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-4 shadow-sm dark:from-emerald-950/30 dark:via-card dark:to-teal-950/20 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-700 text-white"><Target size={20} aria-hidden /></span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-emerald-800 dark:text-emerald-200">Daily focus</p>
            <h2 className="mt-1 text-lg font-black text-foreground">Review {goal} words today</h2>
            <p className="text-sm text-muted-foreground">{reviewedCount} reviewed so far · progress counts cards you rate</p>
          </div>
        </div>
        <button type="button" onClick={onStart} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800">
          Focus now <ArrowDown size={15} aria-hidden />
        </button>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-emerald-900/10 dark:bg-emerald-100/10" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(reviewedCount, goal)} aria-label="Daily flashcard review goal">
        <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold text-muted-foreground">Set goal:</span>
        {DAILY_GOALS.map((value) => (
          <button key={value} type="button" aria-pressed={goal === value} onClick={() => chooseGoal(value)} className="min-h-8 rounded-full border border-border bg-card px-3 text-xs font-semibold text-muted-foreground transition hover:border-emerald-500 hover:text-foreground aria-pressed:border-emerald-700 aria-pressed:bg-emerald-700 aria-pressed:text-white">
            {value} words
          </button>
        ))}
      </div>
    </section>
  );
}
