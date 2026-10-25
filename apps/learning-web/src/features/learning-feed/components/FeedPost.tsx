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
    <article id={id} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md">
      <header className="flex items-center gap-2.5 border-b border-border/70 px-3 py-2.5 sm:px-4">
        <div className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
          <GraduationCap size={20} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-foreground">HSK Academy</p>
          <p className="text-xs text-muted-foreground">{category} · HSK {level}</p>
        </div>
        <CircleHelp size={18} className="text-muted-foreground" aria-hidden />
      </header>
      <div className="grid gap-2.5 px-3 py-3 sm:px-4">
        <h2 className="text-base font-extrabold tracking-tight text-foreground">{title}</h2>
        {children}
        {footer}
      </div>
    </article>
  );
}
