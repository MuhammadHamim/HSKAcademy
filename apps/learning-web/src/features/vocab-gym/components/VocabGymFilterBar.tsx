import { RotateCcw, Search, Shuffle } from "lucide-react";
import type { ID, VocabGymOrderMode } from "@repo/types";

function compactLessonLabel(order: number, titleEn: string): string {
  const trimmed = titleEn.trim();
  if (!trimmed) {
    return `Lesson ${order}`;
  }

  const maxChars = 24;
  const shortTitle =
    trimmed.length > maxChars ? `${trimmed.slice(0, maxChars - 1)}…` : trimmed;

  return `L${order}: ${shortTitle}`;
}

type VocabGymFilterBarProps = {
  query: string;
  allCoursesValue: string;
  selectedCourseId: ID | string;
  selectedLessonId: ID | string;
  orderMode: VocabGymOrderMode;
  courseOptions: Array<{ id: ID; label: string }>;
  lessonOptions: Array<{ _id: ID; order: number; titleEn: string }>;
  onQueryChange: (query: string) => void;
  onCourseChange: (courseId: ID | string) => void;
  onLessonChange: (lessonId: ID | string) => void;
  onOrderChange: (mode: VocabGymOrderMode) => void;
  onShuffle: () => void;
  onReset: () => void;
};

export function VocabGymFilterBar({
  query,
  allCoursesValue,
  selectedCourseId,
  selectedLessonId,
  orderMode,
  courseOptions,
  lessonOptions,
  onQueryChange,
  onCourseChange,
  onLessonChange,
  onOrderChange,
  onShuffle,
  onReset,
}: VocabGymFilterBarProps) {
  return (
    <div className="space-y-2.5 rounded-md border border-border bg-muted/50 p-3 sm:space-y-0 sm:flex sm:items-end sm:gap-2">
      {/* Search */}
      <div className="flex-1 min-w-0 relative">
        <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
          Search
        </label>
        <div className="relative">
          <Search
            size={14}
            aria-hidden
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Chinese, pinyin, or English"
            className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
          />
        </div>
      </div>

      {/* Course Select */}
      <div className="w-full min-w-0 sm:w-48">
        <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
          Course
        </label>
        <select
          value={selectedCourseId}
          onChange={(e) => onCourseChange(e.target.value)}
          className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs font-normal text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
        >
          <option value={allCoursesValue}>All courses</option>
          {courseOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Lesson Select */}
      <div className="w-full min-w-0 sm:w-48">
        <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
          Lesson
        </label>
        <select
          value={selectedLessonId}
          onChange={(e) => onLessonChange(e.target.value)}
          className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2.5 pr-7 text-xs font-normal text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
        >
          <option value="">All lessons</option>
          {lessonOptions.map((opt) => (
            <option key={opt._id} value={opt._id}>
              {compactLessonLabel(opt.order, opt.titleEn)}
            </option>
          ))}
        </select>
      </div>

      {/* Order Select */}
      <div className="w-full min-w-0 sm:w-40">
        <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
          Order
        </label>
        <select
          value={orderMode}
          onChange={(e) => onOrderChange(e.target.value as VocabGymOrderMode)}
          className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs font-normal text-foreground outline-none ring-primary/30 transition focus:border-primary/50 focus:ring-2"
        >
          <option value="lesson">Lesson order</option>
          <option value="random">Random</option>
          <option value="alpha-asc">A to Z</option>
          <option value="alpha-desc">Z to A</option>
        </select>
      </div>

      {/* Shuffle Button */}
      <button
        type="button"
        onClick={onShuffle}
        className="h-9 w-full sm:w-auto px-3 bg-card hover:bg-muted border border-border rounded-md text-xs font-semibold text-foreground transition inline-flex items-center justify-center gap-1.5"
      >
        <Shuffle size={13} aria-hidden />
        <span>Shuffle</span>
      </button>

      <button
        type="button"
        onClick={onReset}
        className="h-9 w-full px-3 rounded-md border border-border bg-card text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground sm:w-auto inline-flex items-center justify-center gap-1.5"
        title="Clear vocabulary filters"
      >
        <RotateCcw size={13} aria-hidden />
        <span>Reset</span>
      </button>
    </div>
  );
}
