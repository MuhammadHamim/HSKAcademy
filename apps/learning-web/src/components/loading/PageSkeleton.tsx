import { cn } from "@repo/utils";

export type SkeletonVariant = "home" | "courses" | "course" | "lesson";

type PageSkeletonProps = {
  variant: SkeletonVariant;
  compact?: boolean;
  className?: string;
};

function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn("skeleton-block rounded-md", className)} />;
}

function SkeletonLine({ className }: { className?: string }) {
  return <div className={cn("skeleton-block h-3 rounded-md", className)} />;
}

function HeaderSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm sm:p-5 dark:border-border dark:bg-card/85">
      <SkeletonLine
        className={cn("w-full max-w-28", compact ? "max-w-20" : "")}
      />
      <SkeletonLine
        className={cn("h-6 w-full max-w-64", compact ? "max-w-40" : "")}
      />
      <SkeletonLine
        className={cn("w-full max-w-96", compact ? "max-w-64" : "")}
      />
      <div className="flex flex-wrap gap-2">
        <SkeletonBlock className="h-7 w-full max-w-28" />
        <SkeletonBlock className="h-7 w-full max-w-28" />
      </div>
    </div>
  );
}

function CourseCardSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm sm:p-5 dark:border-border dark:bg-card/85">
      <div className="flex items-center justify-between gap-2">
        <SkeletonBlock className="h-6 w-16" />
        <SkeletonBlock className="h-6 w-16" />
      </div>
      <SkeletonLine
        className={cn("h-6 w-full max-w-28", compact ? "max-w-20" : "")}
      />
      <SkeletonLine
        className={cn("h-5 w-full max-w-20", compact ? "max-w-14" : "")}
      />
      <SkeletonLine
        className={cn("w-full max-w-24", compact ? "max-w-16" : "")}
      />
      <SkeletonLine
        className={cn("w-full max-w-40", compact ? "max-w-28" : "")}
      />
      <div className="mt-4 flex flex-wrap items-center gap-2 sm:justify-between">
        <SkeletonBlock className="h-7 w-full max-w-24" />
        <SkeletonBlock className="h-7 w-full max-w-20" />
      </div>
    </div>
  );
}

function HomeSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-4">
      <HeaderSkeleton compact={compact} />

      <div className="grid min-w-0 gap-4 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm sm:p-5 md:grid-cols-[minmax(0,1fr)_220px] dark:border-border dark:bg-card/85">
        <div className="grid min-w-0 gap-3">
          <SkeletonBlock
            className={cn("h-7 w-full max-w-32", compact ? "max-w-24" : "")}
          />
          <SkeletonLine
            className={cn("h-8 w-full max-w-72", compact ? "max-w-48" : "")}
          />
          <SkeletonLine
            className={cn("w-full max-w-80", compact ? "max-w-56" : "")}
          />
          <div className="flex flex-wrap gap-2">
            <SkeletonBlock className="h-10 w-full max-w-32" />
            <SkeletonBlock className="h-10 w-full max-w-32" />
          </div>
        </div>
        <div className="grid min-w-0 content-center gap-2 rounded-md border border-stone-200 bg-white p-3 dark:border-border dark:bg-card">
          <SkeletonLine className="w-full max-w-24" />
          <SkeletonLine className="h-8 w-full max-w-20" />
          <SkeletonLine className="w-full max-w-32" />
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid min-w-0 gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm sm:p-5 dark:border-border dark:bg-card/85">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SkeletonLine className="h-7 w-full max-w-44" />
            <SkeletonBlock className="h-7 w-full max-w-20" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <CourseCardSkeleton compact={compact} />
            <CourseCardSkeleton compact={compact} />
            <CourseCardSkeleton compact={compact} />
          </div>
        </div>

        <div className="grid gap-3">
          <SkeletonBlock
            className={cn("h-44 sm:h-52", compact ? "h-32 sm:h-40" : "")}
          />
          <SkeletonBlock
            className={cn("h-36 sm:h-44", compact ? "h-28 sm:h-32" : "")}
          />
        </div>
      </div>
    </div>
  );
}

function CoursesSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-4">
      <HeaderSkeleton compact={compact} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <CourseCardSkeleton compact={compact} />
        <CourseCardSkeleton compact={compact} />
        <CourseCardSkeleton compact={compact} />
        <CourseCardSkeleton compact={compact} />
        <CourseCardSkeleton compact={compact} />
        <CourseCardSkeleton compact={compact} />
      </div>
    </div>
  );
}

function CourseSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-4">
      <HeaderSkeleton compact={compact} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm sm:p-5 dark:border-border dark:bg-card/85">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SkeletonLine className="h-7 w-full max-w-52" />
            <SkeletonBlock className="h-7 w-full max-w-24" />
          </div>
          <SkeletonBlock
            className={cn("h-24 sm:h-28", compact ? "h-20 sm:h-24" : "")}
          />
          <SkeletonBlock
            className={cn("h-24 sm:h-28", compact ? "h-20 sm:h-24" : "")}
          />
          <SkeletonBlock
            className={cn("h-24 sm:h-28", compact ? "h-20 sm:h-24" : "")}
          />
        </div>

        <div className="grid gap-3">
          <SkeletonBlock
            className={cn("h-44 sm:h-52", compact ? "h-32 sm:h-40" : "")}
          />
          <SkeletonBlock
            className={cn("h-36 sm:h-44", compact ? "h-28 sm:h-32" : "")}
          />
        </div>
      </div>
    </div>
  );
}

function LessonSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-4">
      <div className="grid min-w-0 gap-4 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm sm:p-5 lg:grid-cols-[minmax(0,1fr)_300px] dark:border-border dark:bg-card/85">
        <div className="grid min-w-0 gap-2">
          <SkeletonLine className="w-full max-w-40" />
          <SkeletonLine
            className={cn("h-8 w-full max-w-64", compact ? "max-w-44" : "")}
          />
          <SkeletonLine
            className={cn("h-8 w-full max-w-56", compact ? "max-w-36" : "")}
          />
        </div>
        <div className="grid min-w-0 gap-2 rounded-md border border-stone-200 bg-white p-3 dark:border-border dark:bg-card">
          <SkeletonLine className="w-full max-w-20" />
          <SkeletonBlock className="h-2 w-full" />
          <SkeletonLine className="w-full max-w-32" />
          <SkeletonBlock className="h-10 w-full" />
        </div>
      </div>

      <SkeletonBlock className={cn("h-16 sm:h-20", compact ? "h-14" : "")} />

      <div className="grid grid-cols-2 gap-2 rounded-md border border-stone-200 bg-white/80 p-3 shadow-sm sm:flex sm:flex-wrap dark:border-border dark:bg-card/85">
        <SkeletonBlock className="h-10 w-full max-w-24" />
        <SkeletonBlock className="h-10 w-full max-w-24" />
        <SkeletonBlock className="h-10 w-full max-w-24" />
        <SkeletonBlock className="h-10 w-full max-w-24" />
      </div>

      <SkeletonBlock
        className={cn("h-64 sm:h-80", compact ? "h-56 sm:h-64" : "")}
      />
    </div>
  );
}

export function PageSkeleton({
  variant,
  compact,
  className,
}: PageSkeletonProps) {
  return (
    <div className={cn("grid gap-4", className)}>
      {variant === "home" ? <HomeSkeleton compact={compact} /> : null}
      {variant === "courses" ? <CoursesSkeleton compact={compact} /> : null}
      {variant === "course" ? <CourseSkeleton compact={compact} /> : null}
      {variant === "lesson" ? <LessonSkeleton compact={compact} /> : null}
    </div>
  );
}
