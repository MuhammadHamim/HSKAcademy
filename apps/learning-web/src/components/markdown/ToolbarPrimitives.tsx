import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@repo/utils";

type ToolbarButtonProps = {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
};

type ToolbarSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
};

const TOOLBAR_BUTTON_CLASS =
  "inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-stone-600 transition-colors hover:bg-amber-100 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 dark:text-muted-foreground dark:hover:bg-amber-500/15 dark:hover:text-amber-200";

const TOOLBAR_SELECT_CLASS =
  "h-7 cursor-pointer rounded-md border border-amber-200 bg-white px-1.5 text-[11px] font-semibold text-stone-700 outline-none transition-colors hover:border-amber-300 focus-visible:ring-2 focus-visible:ring-amber-500/50 dark:border-amber-500/30 dark:bg-slate-900/80 dark:text-slate-100";

export function ToolbarButton({
  label,
  icon: Icon,
  onClick,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={TOOLBAR_BUTTON_CLASS}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

export function ToolbarSelect({
  label,
  value,
  onChange,
  children,
  className,
}: ToolbarSelectProps) {
  return (
    <select
      aria-label={label}
      title={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(TOOLBAR_SELECT_CLASS, className)}
    >
      {children}
    </select>
  );
}

export function ToolbarDivider() {
  return (
    <span
      aria-hidden
      className="mx-0.5 hidden h-5 w-px shrink-0 bg-amber-200 dark:bg-amber-500/25 sm:inline-block"
    />
  );
}
