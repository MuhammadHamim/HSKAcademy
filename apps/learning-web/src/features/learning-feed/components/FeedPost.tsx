import type { ReactNode } from "react";
import { CircleHelp, GraduationCap } from "lucide-react";

export function FeedPost({
  id,
  category,
  level,
  title,
  children,
  footer,
}: {
  id?: string;
  category: string;
  level: number;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <article id={id} className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md">
      <header className="flex items-center gap-3 border-b border-border/70 px-4 py-3 sm:px-5">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-700 text-white">
          <GraduationCap size={20} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-foreground">HSK Academy</p>
          <p className="text-xs text-muted-foreground">{category} · HSK {level}</p>
        </div>
        <CircleHelp size={18} className="text-muted-foreground" aria-hidden />
      </header>
      <div className="grid gap-3 px-4 py-4 sm:px-5">
        <h2 className="text-base font-extrabold tracking-tight text-foreground">{title}</h2>
        {children}
        {footer}
      </div>
    </article>
  );
}
