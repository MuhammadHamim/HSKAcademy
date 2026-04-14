import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";

type CourseBulkUploadPanelProps = {
  title: string;
  description: string;
  formatModalTitle: string;
  formatModalDescription: string;
  formatExample: string;
  value: string;
  onValueChange: (value: string) => void;
  lessonCount: number;
  itemCount: number;
  extraPreviewLabel?: string;
  extraPreviewCount?: number;
  previewError?: string | null;
  actionLabel: string;
  autoFillCourseLabel?: string;
  onAutoFillCourse?: () => void;
  autoFillCourseDisabled?: boolean;
  autoFillLessonLabel?: string;
  onAutoFillLesson?: () => void;
  autoFillLessonDisabled?: boolean;
  disabled?: boolean;
  isUploading?: boolean;
  onUpload: () => void;
};

export function CourseBulkUploadPanel({
  title,
  description,
  formatModalTitle,
  formatModalDescription,
  formatExample,
  value,
  onValueChange,
  lessonCount,
  itemCount,
  extraPreviewLabel,
  extraPreviewCount,
  previewError,
  actionLabel,
  autoFillCourseLabel,
  onAutoFillCourse,
  autoFillCourseDisabled = false,
  autoFillLessonLabel,
  onAutoFillLesson,
  autoFillLessonDisabled = false,
  disabled = false,
  isUploading = false,
  onUpload,
}: CourseBulkUploadPanelProps) {
  return (
    <div className="space-y-3 rounded-md border border-border/50 bg-muted/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-foreground">{title}</h4>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>

        <PasteFormatModal
          title={formatModalTitle}
          description={formatModalDescription}
          formatExample={formatExample}
          triggerLabel="View JSON Format"
          aiPromptPrefix="Return valid JSON only (no markdown, no comments). Follow this exact schema:"
        />
      </div>

      <textarea
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        rows={14}
        placeholder={formatExample}
        className="h-80 w-full rounded-md border border-border/60 bg-background/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={disabled || isUploading}
      />

      <div className="rounded-md border border-border/50 bg-background/70 p-3 text-xs text-muted-foreground">
        <p>
          Preview: {lessonCount} lesson(s), {itemCount} item(s)
          {typeof extraPreviewCount === "number" && extraPreviewLabel
            ? `, ${extraPreviewCount} ${extraPreviewLabel}`
            : ""}
          .
        </p>
        {previewError ? (
          <p className="mt-1 text-destructive">{previewError}</p>
        ) : lessonCount > 0 ? (
          <p className="mt-1 text-emerald-700">JSON looks valid.</p>
        ) : null}
        <p className="mt-1">
          Missing pinyin is auto-generated from Chinese text during course
          upload.
        </p>
        <p className="mt-1">
          Upload speed and chunking are handled automatically.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {onAutoFillCourse && autoFillCourseLabel ? (
          <button
            type="button"
            className="admin-button"
            onClick={onAutoFillCourse}
            disabled={disabled || isUploading || autoFillCourseDisabled}
          >
            {autoFillCourseLabel}
          </button>
        ) : null}

        {onAutoFillLesson && autoFillLessonLabel ? (
          <button
            type="button"
            className="admin-button"
            onClick={onAutoFillLesson}
            disabled={disabled || isUploading || autoFillLessonDisabled}
          >
            {autoFillLessonLabel}
          </button>
        ) : null}

        <button
          type="button"
          className="admin-button admin-button-primary"
          onClick={onUpload}
          disabled={disabled || isUploading}
        >
          {isUploading ? "Uploading..." : actionLabel}
        </button>
      </div>
    </div>
  );
}
