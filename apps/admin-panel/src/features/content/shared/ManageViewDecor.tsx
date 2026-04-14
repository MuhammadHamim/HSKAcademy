import type { ReactNode } from "react";
import { Search, X } from "lucide-react";

type ParentScopeBadge = {
  label: string;
  value: string;
  tone?: "default" | "accent";
};

type ParentScopeBadgesProps = {
  items: ParentScopeBadge[];
};

export function ParentScopeBadges({ items }: ParentScopeBadgesProps) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {items
        .filter((item) => item.value.trim().length > 0)
        .map((item, index) => {
          const toneClass =
            item.tone === "accent"
              ? "border-primary/25 bg-primary/10 text-primary"
              : "border-border/60 bg-background/70 text-muted-foreground";

          return (
            <span
              key={`${item.label}-${index}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-widest ${toneClass}`}
            >
              <span>{item.label}</span>
              <span className="normal-case tracking-tight text-xs font-semibold">
                {item.value}
              </span>
            </span>
          );
        })}
    </div>
  );
}

type ManageFilterPanelProps = {
  searchValue: string;
  onSearchChange: (value: string) => void;
  resultCount: number;
  totalCount: number;
  placeholder: string;
  beforeSearch?: ReactNode;
  afterSearch?: ReactNode;
  courseLabel?: string;
  lessonLabel?: string;
};

export function ManageFilterPanel({
  searchValue,
  onSearchChange,
  resultCount,
  totalCount,
  placeholder,
  beforeSearch,
  afterSearch,
  courseLabel,
  lessonLabel,
}: ManageFilterPanelProps) {
  return (
    <div className="rounded-md border border-border/40 bg-background/50 p-4 shadow-sm backdrop-blur-sm md:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/80">
          Manage Filters
        </p>
        <span className="inline-flex rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-primary">
          {resultCount}/{totalCount} visible
        </span>
      </div>

      <div className="space-y-3">
        {beforeSearch || afterSearch ? (
          <div className="grid gap-3 lg:grid-cols-2 lg:items-end">
            <div>{beforeSearch ?? null}</div>
            <div>{afterSearch ?? null}</div>
          </div>
        ) : null}

        <label className="relative block">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={placeholder}
            className="h-10 w-full rounded-md border border-border/60 bg-background/85 pl-8 pr-8 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground/70 focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
          />
          {searchValue ? (
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
            >
              <X size={12} />
            </button>
          ) : null}
        </label>
      </div>

      {courseLabel || lessonLabel ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {courseLabel ? (
            <span className="inline-flex rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Course:
              <span className="ml-1 normal-case font-semibold">
                {courseLabel}
              </span>
            </span>
          ) : null}

          {lessonLabel ? (
            <span className="inline-flex rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Lesson:
              <span className="ml-1 normal-case font-semibold">
                {lessonLabel}
              </span>
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
