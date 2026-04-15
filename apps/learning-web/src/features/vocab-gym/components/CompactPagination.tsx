import { ChevronLeft, ChevronRight } from "lucide-react";

type CompactPaginationProps = {
  page: number;
  totalPages: number;
  pageStart: number;
  pageEnd: number;
  totalCount: number;
  pageSize: number;
  pageSizeOptions: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
};

export function CompactPagination({
  page,
  totalPages,
  pageStart,
  pageEnd,
  totalCount,
  pageSize,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
}: CompactPaginationProps) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-md border border-border bg-muted/30 px-3 py-2.5 text-xs">
      {/* Info Left */}
      <div className="text-muted-foreground font-medium order-2 sm:order-1">
        <span className="font-semibold text-foreground">{pageStart}</span>
        <span>–</span>
        <span className="font-semibold text-foreground">{pageEnd}</span>
        <span> of </span>
        <span className="font-semibold text-foreground">{totalCount}</span>
      </div>

      {/* Controls Center */}
      <div className="flex items-center justify-between gap-2 order-1 sm:order-2">
        {/* Page size select */}
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-muted-foreground">Show</span>
          <select
            value={pageSize}
            onChange={(e) => {
              const size = Number.parseInt(e.target.value, 10);
              if (Number.isFinite(size) && size > 0) {
                onPageSizeChange(size);
              }
            }}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
          >
            {pageSizeOptions.map((opt) => (
              <option key={`size-${opt}`} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {/* Navigation buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={(event) => {
              event.currentTarget.blur();
              onPageChange(Math.max(1, page - 1));
            }}
            disabled={page <= 1}
            className="h-8 px-2 rounded-md border border-border bg-card hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition inline-flex items-center"
            title="Previous page"
          >
            <ChevronLeft size={14} aria-hidden />
          </button>

          <div className="flex items-center gap-1 px-1.5">
            <span className="font-semibold text-foreground">{page}</span>
            <span className="text-muted-foreground">/</span>
            <span className="text-muted-foreground">{totalPages}</span>
          </div>

          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={(event) => {
              event.currentTarget.blur();
              onPageChange(Math.min(totalPages, page + 1));
            }}
            disabled={page >= totalPages}
            className="h-8 px-2 rounded-md border border-border bg-card hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition inline-flex items-center"
            title="Next page"
          >
            <ChevronRight size={14} aria-hidden />
          </button>
        </div>
      </div>

      {/* Page Select Right */}
      <div className="flex items-center gap-1.5 order-3 sm:order-3">
        <span className="text-muted-foreground">Page</span>
        <select
          value={page}
          onChange={(e) => {
            const p = Number.parseInt(e.target.value, 10);
            if (Number.isFinite(p) && p > 0) {
              e.currentTarget.blur();
              onPageChange(p);
            }
          }}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
        >
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <option key={`page-${p}`} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
