type CourseDraftLesson = {
  lessonOrder: number;
  items: unknown[];
};

type CourseDraftLessonNavigatorProps = {
  title: string;
  description: string;
  itemLabel: string;
  lessons: CourseDraftLesson[];
  activeLessonOrder: number | null;
  disabled?: boolean;
  isUploading?: boolean;
  onSelectLesson: (lessonOrder: number) => void;
  onClearDraft: () => void;
  onUploadDraft: () => void;
};

function pluralize(count: number, singular: string) {
  return count === 1 ? singular : `${singular}s`;
}

function toPreviewJson(items: unknown[]): string {
  try {
    return JSON.stringify(items, null, 2);
  } catch {
    return "Unable to render preview for this lesson.";
  }
}

export function CourseDraftLessonNavigator({
  title,
  description,
  itemLabel,
  lessons,
  activeLessonOrder,
  disabled = false,
  isUploading = false,
  onSelectLesson,
  onClearDraft,
  onUploadDraft,
}: CourseDraftLessonNavigatorProps) {
  const sortedLessons = [...lessons].sort(
    (left, right) => left.lessonOrder - right.lessonOrder,
  );

  const resolvedActiveLessonOrder =
    activeLessonOrder ?? sortedLessons[0]?.lessonOrder ?? null;

  const totalItems = sortedLessons.reduce(
    (sum, lesson) => sum + lesson.items.length,
    0,
  );

  return (
    <div className="space-y-4 rounded-md border border-border/50 bg-card/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-foreground">{title}</h4>
          <p className="text-xs text-muted-foreground">{description}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {sortedLessons.length} lesson(s), {totalItems} total{" "}
            {pluralize(totalItems, itemLabel)}. Edit one lesson at a time below
            using the standard lesson form.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="admin-button"
            disabled={disabled || isUploading}
            onClick={onClearDraft}
          >
            Clear Draft
          </button>
          <button
            type="button"
            className="admin-button admin-button-primary"
            disabled={disabled || isUploading}
            onClick={onUploadDraft}
          >
            {isUploading ? "Uploading..." : "Upload Reviewed Course Draft"}
          </button>
        </div>
      </div>

      <div className="grid gap-2 md:grid-cols-[minmax(220px,320px)_1fr] md:items-end">
        <label className="space-y-1">
          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/80">
            Course Draft Lesson
          </span>
          <select
            value={resolvedActiveLessonOrder ?? ""}
            onChange={(event) => {
              const nextLessonOrder = Number(event.target.value);
              if (Number.isFinite(nextLessonOrder) && nextLessonOrder > 0) {
                onSelectLesson(Math.trunc(nextLessonOrder));
              }
            }}
            className="h-10 w-full rounded-md border border-border/60 bg-background/85 px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
            disabled={disabled || isUploading || sortedLessons.length === 0}
          >
            {sortedLessons.map((lesson) => {
              const itemCount = lesson.items.length;
              return (
                <option key={lesson.lessonOrder} value={lesson.lessonOrder}>
                  {`Lesson ${lesson.lessonOrder} (${itemCount} ${pluralize(itemCount, itemLabel)})`}
                </option>
              );
            })}
          </select>
        </label>

        <div className="rounded-md border border-border/40 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
          {resolvedActiveLessonOrder ? (
            <p>
              Editing lesson {resolvedActiveLessonOrder} in the existing lesson
              form. Changes are synced to the course draft automatically.
            </p>
          ) : (
            <p>Select a lesson to start reviewing the course draft.</p>
          )}
        </div>
      </div>

      <div className="space-y-2 rounded-md border border-border/40 bg-muted/20 p-3">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/80">
          All Lessons Filled Content
        </p>

        <div className="space-y-2">
          {sortedLessons.map((lesson) => {
            const itemCount = lesson.items.length;
            const isEditingLesson =
              resolvedActiveLessonOrder === lesson.lessonOrder;

            return (
              <div
                key={`course-draft-lesson-${lesson.lessonOrder}`}
                className="space-y-2 rounded-md border border-border/50 bg-card/70 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground">
                    Lesson {lesson.lessonOrder} ({itemCount}{" "}
                    {pluralize(itemCount, itemLabel)})
                  </p>

                  <button
                    type="button"
                    className="admin-button h-8 px-2"
                    disabled={disabled || isUploading}
                    onClick={() => {
                      onSelectLesson(lesson.lessonOrder);
                    }}
                  >
                    {isEditingLesson ? "Editing In Form" : "Edit In Form"}
                  </button>
                </div>

                <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-md border border-border/50 bg-background/80 p-2 text-[11px] leading-5 text-foreground">
                  {toPreviewJson(lesson.items)}
                </pre>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
