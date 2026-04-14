type ContentLoadingSkeletonProps = {
  rows?: number;
  compact?: boolean;
};

export function ContentLoadingSkeleton({
  rows = 3,
  compact = false,
}: ContentLoadingSkeletonProps) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={`skeleton-row-${index}`}
          className="animate-pulse rounded-md border border-border/40 bg-background/70 p-4"
        >
          <div className="space-y-2">
            <div
              className={[
                "rounded-md bg-muted/60",
                compact ? "h-3 w-1/4" : "h-4 w-1/3",
              ].join(" ")}
            />
            <div className="h-3 w-3/4 rounded-md bg-muted/50" />
            <div className="h-3 w-1/2 rounded-md bg-muted/40" />
          </div>
        </div>
      ))}
    </div>
  );
}
