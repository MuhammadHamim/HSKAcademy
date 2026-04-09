import type { BulkExecutionMode } from "@/features/content/shared/courseBulkImport";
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
  executionMode: BulkExecutionMode;
  onExecutionModeChange: (mode: BulkExecutionMode) => void;
  batchSize: number;
  onBatchSizeChange: (value: number) => void;
  maxParallelLessons: number;
  onMaxParallelLessonsChange: (value: number) => void;
  actionLabel: string;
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
  executionMode,
  onExecutionModeChange,
  batchSize,
  onBatchSizeChange,
  maxParallelLessons,
  onMaxParallelLessonsChange,
  actionLabel,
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
        className="h-80 w-full rounded-md border border-border/60 bg-white/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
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
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Execution Mode</span>
          <select
            value={executionMode}
            onChange={(event) =>
              onExecutionModeChange(
                event.target.value === "parallel" ? "parallel" : "sequential",
              )
            }
            disabled={disabled || isUploading}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
          >
            <option value="sequential">Sequential (safe)</option>
            <option value="parallel">Parallel (faster)</option>
          </select>
        </label>

        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Items Per Request</span>
          <input
            type="number"
            min={1}
            max={500}
            value={batchSize}
            onChange={(event) => onBatchSizeChange(Number(event.target.value))}
            disabled={disabled || isUploading}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
          />
        </label>

        <label className="space-y-1 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">
            Parallel Lessons
          </span>
          <input
            type="number"
            min={1}
            max={8}
            value={maxParallelLessons}
            onChange={(event) =>
              onMaxParallelLessonsChange(Number(event.target.value))
            }
            disabled={disabled || isUploading || executionMode !== "parallel"}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
          />
        </label>
      </div>

      <button
        type="button"
        className="admin-button admin-button-primary"
        onClick={onUpload}
        disabled={disabled || isUploading}
      >
        {isUploading ? "Uploading..." : actionLabel}
      </button>
    </div>
  );
}
