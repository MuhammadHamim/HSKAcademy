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
    <div className="rounded-md border border-blue-200 bg-blue-50/60 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
          {title}
        </p>
        {lessonSelected ? (
          <span className="admin-pill border-blue-600 bg-blue-600 text-white">
            {items.length} total
          </span>
        ) : null}
      </div>

      {!lessonSelected ? (
        <p className="mt-2 text-sm text-muted-foreground">{promptMessage}</p>
      ) : isLoading ? (
        <div className="mt-2 animate-pulse">
          <div className="flex flex-col gap-2">
            <div className="h-3 w-40 rounded-md bg-blue-100" />
            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-24 rounded-md bg-blue-100" />
              <div className="h-6 w-32 rounded-md bg-blue-100" />
              <div className="h-6 w-20 rounded-md bg-blue-100" />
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
