import { ChevronsLeft, ChevronsRight, ChevronLeft, ChevronRight } from "lucide-react";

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
  const pageItems = Array.from(
    new Set(
      [1, page - 1, page, page + 1, totalPages].filter(
        (value) => value >= 1 && value <= totalPages,
      ),
    ),
  ).sort((left, right) => left - right);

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
            onClick={() => onPageChange(1)}
            disabled={page <= 1}
            className="hidden h-8 w-8 items-center justify-center rounded-md border border-border bg-card transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"
            title="First page"
            aria-label="First page"
          >
            <ChevronsLeft size={14} aria-hidden />
          </button>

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
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            title="Previous page"
          >
            <ChevronLeft size={14} aria-hidden />
          </button>

          <div className="flex items-center gap-1 px-1">
            {pageItems.map((pageItem, index) => {
              const previousPage = pageItems[index - 1];
              const showGap =
                typeof previousPage === "number" && pageItem - previousPage > 1;

              return (
                <span key={pageItem} className="flex items-center gap-1">
                  {showGap ? (
                    <span className="px-0.5 text-muted-foreground">…</span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onPageChange(pageItem)}
                    aria-current={pageItem === page ? "page" : undefined}
                    className={[
                      "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-1.5 font-semibold transition",
                      pageItem === page
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                    ].join(" ")}
                  >
                    {pageItem}
                  </button>
                </span>
              );
            })}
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            title="Next page"
          >
            <ChevronRight size={14} aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={page >= totalPages}
            className="hidden h-8 w-8 items-center justify-center rounded-md border border-border bg-card transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 sm:inline-flex"
            title="Last page"
            aria-label="Last page"
          >
            <ChevronsRight size={14} aria-hidden />
          </button>
        </div>
      </div>

      <div className="order-3 text-right text-muted-foreground sm:text-left">
        Page <span className="font-semibold text-foreground">{page}</span> of{" "}
        <span className="font-semibold text-foreground">{totalPages}</span>
      </div>
    </div>
  );
}
