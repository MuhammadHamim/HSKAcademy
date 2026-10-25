import type { ReactNode } from "react";
import { Bookmark, CircleHelp, GraduationCap, Heart } from "lucide-react";

export function FeedPost({
  category,
  level,
  title,
  children,
  footer,
  helpful,
  onHelpful,
}: {
  category: string;
  level: number;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  helpful?: boolean;
  onHelpful?: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md">
      <header className="flex items-center gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-700 text-white">
          <GraduationCap size={20} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-foreground">HSK Academy</p>
          <p className="text-xs text-muted-foreground">{category} · HSK {level}</p>
        </div>
        <CircleHelp size={18} className="text-muted-foreground" aria-hidden />
      </header>
      <div className="grid gap-4 px-5 py-5 sm:px-6">
        <h2 className="text-lg font-extrabold tracking-tight text-foreground">{title}</h2>
        {children}
        {footer}
      </div>
      {onHelpful ? (
        <footer className="flex items-center justify-between border-t border-border/70 px-5 py-3 sm:px-6">
          <span className="text-xs text-muted-foreground">A small step counts. Keep going!</span>
          <button
            type="button"
            onClick={onHelpful}
            aria-pressed={helpful}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground aria-pressed:bg-rose-50 aria-pressed:text-rose-700"
          >
            <Heart size={15} fill={helpful ? "currentColor" : "none"} aria-hidden />
            Helpful
          </button>
        </footer>
      ) : null}
    </article>
  );
}

export function SaveWordButton({
  saved,
  onClick,
}: {
  saved: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
    >
      <Bookmark size={14} fill={saved ? "currentColor" : "none"} aria-hidden />
      {saved ? "Saved" : "Save word"}
    </button>
  );
}
