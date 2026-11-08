type LessonContentSummaryItem = {
  id: string;
  label: string;
};

type LessonContentSummaryCardProps = {
  title: string;
  lessonSelected: boolean;
  isLoading: boolean;
  items: LessonContentSummaryItem[];
  emptyMessage: string;
  promptMessage: string;
};

export function LessonContentSummaryCard({
  title,
  lessonSelected,
  isLoading,
  items,
  emptyMessage,
  promptMessage,
}: LessonContentSummaryCardProps) {
  return (
    <div className="rounded-md border border-border/60 bg-card/70 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-foreground">
          {title}
        </p>
        {lessonSelected ? (
          <span className="admin-pill">
            {items.length} total
          </span>
        ) : null}
      </div>

      {!lessonSelected ? (
        <p className="mt-2 text-sm text-muted-foreground">{promptMessage}</p>
      ) : isLoading ? (
        <div className="mt-2 animate-pulse">
          <div className="flex flex-col gap-2">
            <div className="h-3 w-40 rounded-md bg-muted" />
            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-24 rounded-md bg-muted" />
              <div className="h-6 w-32 rounded-md bg-muted" />
              <div className="h-6 w-20 rounded-md bg-muted" />
            </div>
          </div>
        </div>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{emptyMessage}</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {items.map((item) => (
            <span
              key={item.id}
              className="rounded-md border border-primary/25 bg-background px-2 py-1 text-xs text-foreground"
            >
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
