import { ArrowRight, CheckCircle2, TriangleAlert } from "lucide-react";

type LessonFlowActionProps = {
  title: string;
  description?: string;
  ctaLabel: string;
  onCtaClick: () => void;
  disabled?: boolean;
  intent?: "next" | "complete";
};

export function LessonFlowAction({
  title,
  description,
  ctaLabel,
  onCtaClick,
  disabled = false,
  intent = "next",
}: LessonFlowActionProps) {
  const isCompleteIntent = intent === "complete";

  return (
    <div className="grid gap-3 rounded-md border border-stone-200 bg-white/95 p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-4 dark:border-border dark:bg-card/95">
      <div className="grid gap-1">
        <h4 className="text-sm font-bold text-stone-900 dark:text-foreground">
          {title}
        </h4>
        {description ? (
          <p className="text-xs text-stone-600 dark:text-muted-foreground">
            {description}
          </p>
        ) : null}
        <p className="inline-flex items-center text-xs font-medium text-red-500 dark:text-amber-300">
          <TriangleAlert size={12} aria-hidden />
          Warning: Translations/meanings are AI-generated and may contain
          mistakes.
        </p>
      </div>

      <button
        type="button"
        className={[
          "inline-flex h-10 items-center justify-center gap-1.5 rounded-md border px-4 text-sm font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60",
          isCompleteIntent
            ? "border-red-700 bg-red-600 text-white hover:bg-red-700 dark:border-red-500/55 dark:bg-red-500/35 dark:text-red-100 dark:hover:bg-red-500/45"
            : "border-stone-300 bg-white text-stone-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-border dark:bg-card dark:text-foreground dark:hover:border-amber-500/45 dark:hover:bg-amber-500/14 dark:hover:text-amber-200",
        ].join(" ")}
        onClick={onCtaClick}
        disabled={disabled}
      >
        {isCompleteIntent ? (
          <CheckCircle2 size={16} aria-hidden />
        ) : (
          <ArrowRight size={16} aria-hidden />
        )}
        {ctaLabel}
      </button>
    </div>
  );
}
