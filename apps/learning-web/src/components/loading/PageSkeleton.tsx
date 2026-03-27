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
    <div className="grid gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm">
      <SkeletonLine className={cn("w-28", compact ? "w-20" : "")} />
      <SkeletonLine className={cn("h-6 w-64", compact ? "w-40" : "")} />
      <SkeletonLine className={cn("w-96", compact ? "w-64" : "")} />
      <div className="flex flex-wrap gap-2">
        <SkeletonBlock className="h-7 w-28" />
        <SkeletonBlock className="h-7 w-28" />
      </div>
    </div>
  );
}

function CourseCardSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <SkeletonBlock className="h-6 w-16" />
        <SkeletonBlock className="h-6 w-16" />
      </div>
      <SkeletonLine className={cn("h-6 w-28", compact ? "w-20" : "")} />
      <SkeletonLine className={cn("h-5 w-20", compact ? "w-14" : "")} />
      <SkeletonLine className={cn("w-24", compact ? "w-16" : "")} />
      <SkeletonLine className={cn("w-40", compact ? "w-28" : "")} />
      <div className="mt-4 flex items-center justify-between gap-2">
        <SkeletonBlock className="h-7 w-24" />
        <SkeletonBlock className="h-7 w-20" />
      </div>
    </div>
  );
}

function HomeSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-4">
      <HeaderSkeleton compact={compact} />

      <div className="grid gap-4 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm md:grid-cols-[minmax(0,1fr)_220px]">
        <div className="grid gap-3">
          <SkeletonBlock className={cn("h-7 w-32", compact ? "w-24" : "")} />
          <SkeletonLine className={cn("h-8 w-72", compact ? "w-48" : "")} />
          <SkeletonLine className={cn("w-80", compact ? "w-56" : "")} />
          <div className="flex flex-wrap gap-2">
            <SkeletonBlock className="h-10 w-32" />
            <SkeletonBlock className="h-10 w-32" />
          </div>
        </div>
        <div className="grid content-center gap-2 rounded-md border border-stone-200 bg-white p-3">
          <SkeletonLine className="w-24" />
          <SkeletonLine className="h-8 w-20" />
          <SkeletonLine className="w-32" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <SkeletonLine className="h-7 w-44" />
            <SkeletonBlock className="h-7 w-20" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <CourseCardSkeleton compact={compact} />
            <CourseCardSkeleton compact={compact} />
            <CourseCardSkeleton compact={compact} />
          </div>
        </div>

        <div className="grid gap-3">
          <SkeletonBlock className={cn("h-52", compact ? "h-40" : "")} />
          <SkeletonBlock className={cn("h-44", compact ? "h-32" : "")} />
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

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-3 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <SkeletonLine className="h-7 w-52" />
            <SkeletonBlock className="h-7 w-24" />
          </div>
          <SkeletonBlock className={cn("h-30", compact ? "h-20" : "")} />
          <SkeletonBlock className={cn("h-30", compact ? "h-20" : "")} />
          <SkeletonBlock className={cn("h-30", compact ? "h-20" : "")} />
        </div>

        <div className="grid gap-3">
          <SkeletonBlock className={cn("h-52", compact ? "h-40" : "")} />
          <SkeletonBlock className={cn("h-44", compact ? "h-32" : "")} />
        </div>
      </div>
    </div>
  );
}

function LessonSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 rounded-md border border-stone-200 bg-white/80 p-4 shadow-sm lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-2">
          <SkeletonLine className="w-40" />
          <SkeletonLine className={cn("h-8 w-64", compact ? "w-44" : "")} />
          <SkeletonLine className={cn("h-8 w-56", compact ? "w-36" : "")} />
        </div>
        <div className="grid gap-2 rounded-md border border-stone-200 bg-white p-3">
          <SkeletonLine className="w-20" />
          <SkeletonBlock className="h-2 w-full" />
          <SkeletonLine className="w-32" />
          <SkeletonBlock className="h-10 w-full" />
        </div>
      </div>

      <SkeletonBlock className={cn("h-20", compact ? "h-14" : "")} />

      <div className="flex flex-wrap gap-2 rounded-md border border-stone-200 bg-white/80 p-3 shadow-sm">
        <SkeletonBlock className="h-10 w-24" />
        <SkeletonBlock className="h-10 w-24" />
        <SkeletonBlock className="h-10 w-24" />
        <SkeletonBlock className="h-10 w-24" />
      </div>

      <SkeletonBlock className={cn("h-80", compact ? "h-56" : "")} />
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
