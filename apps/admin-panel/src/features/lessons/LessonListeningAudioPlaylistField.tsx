import { useMemo, useState } from "react";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext, useWatch } from "react-hook-form";
import {
  FORM_DESCRIPTION_STYLES,
  FORM_INPUT_BASE_STYLES,
  FORM_INPUT_SIZE_STYLES,
  FORM_LABEL_STYLES,
} from "@repo/forms";
import { cn } from "@repo/utils";
import { ArrowDown, ArrowUp, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import {
  formatFileSize,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { uploadAdminLargeListeningAudioData } from "@/features/content/services/admin-media-data.service";

const DEFAULT_MAX_ITEMS = 5;
const LESSON_LISTENING_UPLOAD_PURPOSE = "lessons-bulk-listening-audio";
const ACCEPTED_AUDIO_TYPES = ".mp3,.wav,.m4a,.aac,.ogg,.webm,audio/*";

function normalizeAudioUrl(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeAudioUrlList(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of value) {
    const candidate = normalizeAudioUrl(item);
    if (!candidate || seen.has(candidate)) {
      continue;
    }

    seen.add(candidate);
    normalized.push(candidate);

    if (normalized.length >= maxItems) {
      break;
    }
  }

  return normalized;
}

function isValidAbsoluteUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

type LessonListeningAudioPlaylistFieldProps<TValues extends FieldValues> = {
  name: Path<TValues>;
  label: string;
  accessToken: string;
  className?: string;
  description?: string;
  maxItems?: number;
};

export function LessonListeningAudioPlaylistField<TValues extends FieldValues>({
  name,
  label,
  accessToken,
  className,
  description,
  maxItems = DEFAULT_MAX_ITEMS,
}: LessonListeningAudioPlaylistFieldProps<TValues>) {
  const {
    control,
    setValue,
    formState: { errors },
  } = useFormContext<TValues>();

  const watchedValue = useWatch({ control, name });
  const urls = useMemo(
    () => normalizeAudioUrlList(watchedValue, maxItems),
    [maxItems, watchedValue],
  );

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [manualUrl, setManualUrl] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [manualError, setManualError] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);

  const fieldError = errors[name];

  const commitUrls = (nextUrls: string[]) => {
    const normalized = normalizeAudioUrlList(nextUrls, maxItems);
    setValue(name, normalized as TValues[Path<TValues>], {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= urls.length) {
      return;
    }

    const next = [...urls];
    const sourceValue = next[index];
    const targetValue = next[target];
    if (!sourceValue || !targetValue) {
      return;
    }

    next[index] = targetValue;
    next[target] = sourceValue;
    commitUrls(next);
  };

  const removeItem = (index: number) => {
    const next = urls.filter((_, itemIndex) => itemIndex !== index);
    commitUrls(next);
  };

  const addManualUrl = () => {
    setManualError("");
    const normalized = normalizeAudioUrl(manualUrl);

    if (!normalized) {
      const message = "Enter an audio URL before adding.";
      setManualError(message);
      return;
    }

    if (!isValidAbsoluteUrl(normalized)) {
      const message = "Use a valid absolute URL (http or https).";
      setManualError(message);
      return;
    }

    if (urls.includes(normalized)) {
      setManualUrl("");
      return;
    }

    if (urls.length >= maxItems) {
      const message = `Maximum ${maxItems} listening audio tracks are allowed.`;
      setManualError(message);
      return;
    }

    commitUrls([...urls, normalized]);
    setManualUrl("");
  };

  const uploadSelectedFiles = async () => {
    if (selectedFiles.length === 0) {
      const message = "Select one or more audio files first.";
      setUploadError(message);
      toast.error("Upload blocked", { description: message });
      return;
    }

    const availableSlots = Math.max(0, maxItems - urls.length);
    if (availableSlots <= 0) {
      const message = `Maximum ${maxItems} listening audio tracks are already assigned.`;
      setUploadError(message);
      toast.error("Upload blocked", { description: message });
      return;
    }

    const filesToUpload = selectedFiles.slice(0, availableSlots);

    if (filesToUpload.length < selectedFiles.length) {
      toast.info("Upload list trimmed", {
        description: `Only ${availableSlots} file(s) were kept to respect the ${maxItems}-track limit.`,
      });
    }

    setIsUploading(true);
    setUploadError("");

    const uploadedUrls: string[] = [];
    const failedFiles: Array<{ name: string; reason: string }> = [];

    for (const file of filesToUpload) {
      try {
        const response = await uploadAdminLargeListeningAudioData(
          file,
          accessToken,
          {
            mediaType: "audio",
            source: "admin-panel",
            purpose: LESSON_LISTENING_UPLOAD_PURPOSE,
          },
        );

        uploadedUrls.push(response.url);
      } catch (error) {
        failedFiles.push({
          name: file.name,
          reason: toErrorMessage(error),
        });
      }
    }

    if (uploadedUrls.length > 0) {
      commitUrls([...urls, ...uploadedUrls]);

      const totalBytes = filesToUpload
        .slice(0, uploadedUrls.length)
        .reduce((sum, file) => sum + file.size, 0);

      toast.success("Listening audio uploaded", {
        description: `${uploadedUrls.length} track(s) added (${formatFileSize(totalBytes)}).`,
      });
    }

    if (failedFiles.length > 0) {
      const message = `${failedFiles.length} file(s) failed: ${failedFiles
        .map((item) => item.name)
        .join(", ")}`;
      setUploadError(message);
      toast.error("Some uploads failed", {
        description: failedFiles[0]?.reason,
      });
    }

    setSelectedFiles([]);
    setFileInputKey((seed) => seed + 1);
    setIsUploading(false);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <label className={FORM_LABEL_STYLES}>{label}</label>

      <div className="grid gap-2 rounded-md border border-border/70 p-3">
        <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <input
            key={fileInputKey}
            type="file"
            multiple
            accept={ACCEPTED_AUDIO_TYPES}
            className={cn(FORM_INPUT_BASE_STYLES, FORM_INPUT_SIZE_STYLES.md)}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              setSelectedFiles(files);
              setUploadError("");
            }}
            disabled={isUploading || urls.length >= maxItems}
          />
          <button
            type="button"
            className="admin-button h-10 gap-2"
            onClick={() => {
              void uploadSelectedFiles();
            }}
            disabled={isUploading || selectedFiles.length === 0}
          >
            <UploadCloud size={14} />
            {isUploading ? "Uploading..." : "Upload & Append"}
          </button>
        </div>

        {selectedFiles.length > 0 ? (
          <p className={FORM_DESCRIPTION_STYLES}>
            Selected: {selectedFiles.map((file) => file.name).join(", ")}
          </p>
        ) : null}

        <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <input
            type="url"
            value={manualUrl}
            placeholder="https://..."
            className={cn(FORM_INPUT_BASE_STYLES, FORM_INPUT_SIZE_STYLES.md)}
            onChange={(event) => {
              setManualUrl(event.target.value);
              setManualError("");
            }}
          />
          <button
            type="button"
            className="admin-button h-10"
            onClick={addManualUrl}
            disabled={urls.length >= maxItems}
          >
            Add URL
          </button>
        </div>

        <div className="space-y-2">
          {urls.length === 0 ? (
            <p className="rounded-md border border-dashed border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              No listening tracks added yet.
            </p>
          ) : (
            urls.map((url, index) => {
              const canMoveUp = index > 0;
              const canMoveDown = index < urls.length - 1;

              return (
                <div
                  key={`${url}-${index}`}
                  className="grid gap-2 rounded-md border border-border/70 bg-background px-3 py-2 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center"
                >
                  <span className="text-xs font-semibold text-muted-foreground">
                    #{index + 1}
                  </span>
                  <p className="truncate text-xs text-foreground" title={url}>
                    {url}
                  </p>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      className="admin-button h-8 px-2"
                      onClick={() => moveItem(index, -1)}
                      disabled={!canMoveUp}
                      title="Move up"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="admin-button h-8 px-2"
                      onClick={() => moveItem(index, 1)}
                      disabled={!canMoveDown}
                      title="Move down"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="admin-button h-8 px-2 text-destructive"
                      onClick={() => removeItem(index)}
                      title="Remove"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <p className={FORM_DESCRIPTION_STYLES}>
        Playback follows this sequence. Upload order is used by default, and you
        can reorder any time. Maximum {maxItems} tracks, up to 30MB each.
      </p>
      {description ? (
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {fieldError ? (
        <p className="text-xs text-destructive">
          {fieldError.message as string}
        </p>
      ) : null}
      {uploadError ? (
        <p className="text-xs text-destructive">{uploadError}</p>
      ) : null}
      {manualError ? (
        <p className="text-xs text-destructive">{manualError}</p>
      ) : null}
    </div>
  );
}
