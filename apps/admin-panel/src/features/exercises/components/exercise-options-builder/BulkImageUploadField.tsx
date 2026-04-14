import { useEffect, useMemo, useState, type ClipboardEvent } from "react";
import { UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { getImageFilesFromClipboard } from "./clipboardImage";
import {
  formatFileSize,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { uploadAdminMediaData } from "@/features/content/services/admin-media-data.service";

type BulkImageUploadFieldProps = {
  label: string;
  accessToken: string;
  onUploaded: (urls: string[]) => void;
  disabled?: boolean;
};

export function BulkImageUploadField({
  label,
  accessToken,
  onUploaded,
  disabled = false,
}: BulkImageUploadFieldProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);

  const queuedImagePreviews = useMemo(
    () =>
      selectedFiles.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    [selectedFiles],
  );

  useEffect(() => {
    return () => {
      for (const preview of queuedImagePreviews) {
        URL.revokeObjectURL(preview.previewUrl);
      }
    };
  }, [queuedImagePreviews]);

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (disabled || isUploading) {
      return;
    }

    const clipboardImages = getImageFilesFromClipboard(event);
    if (clipboardImages.length === 0) {
      return;
    }

    event.preventDefault();
    setSelectedFiles((prev) => [...prev, ...clipboardImages]);
    setUploadError("");

    const pastedBytes = clipboardImages.reduce(
      (sum, file) => sum + file.size,
      0,
    );
    toast.success("Clipboard images added", {
      description: `${clipboardImages.length} image(s) added (${formatFileSize(pastedBytes)}).`,
    });
  };

  const selectedSummary = useMemo(() => {
    if (selectedFiles.length === 0) {
      return "";
    }

    const totalBytes = selectedFiles.reduce((sum, file) => sum + file.size, 0);
    return `${selectedFiles.length} file(s) selected • ${formatFileSize(totalBytes)}`;
  }, [selectedFiles]);

  const removeQueuedAtIndex = (targetIndex: number) => {
    setSelectedFiles((prev) =>
      prev.filter((_, index) => index !== targetIndex),
    );
    setUploadError("");
  };

  const clearQueue = () => {
    setSelectedFiles([]);
    setFileInputKey((seed) => seed + 1);
    setUploadError("");
  };

  return (
    <div
      className="space-y-1 rounded-md border border-border/50 bg-background p-2 text-xs text-muted-foreground"
      onPaste={handlePaste}
    >
      <span className="font-medium text-foreground">{label}</span>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <input
          key={fileInputKey}
          type="file"
          multiple
          accept="image/*"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground"
          disabled={disabled || isUploading}
          onChange={(event) => {
            const nextFiles = Array.from(event.target.files ?? []);
            setSelectedFiles(nextFiles);
            setUploadError("");
          }}
        />
        <button
          type="button"
          className="admin-button h-10 w-full gap-2 lg:w-auto"
          disabled={disabled || isUploading || selectedFiles.length === 0}
          onClick={async () => {
            try {
              if (selectedFiles.length === 0) {
                const message =
                  "Select one or more image files before uploading.";
                setUploadError(message);
                toast.error("Upload blocked", {
                  description: message,
                });
                return;
              }

              setIsUploading(true);
              setUploadError("");
              toast.info("Uploading images", {
                description: `Uploading ${selectedFiles.length} file(s) in sequence.`,
              });

              const uploadedUrls: string[] = [];
              const failedUploads: string[] = [];

              for (const file of selectedFiles) {
                try {
                  const response = await uploadAdminMediaData(
                    file,
                    accessToken,
                    {
                      mediaType: "image",
                      source: "admin-panel",
                      purpose: label,
                    },
                  );
                  uploadedUrls.push(response.url);
                } catch (error) {
                  failedUploads.push(`${file.name}: ${toErrorMessage(error)}`);
                }
              }

              if (uploadedUrls.length > 0) {
                onUploaded(uploadedUrls);
                setSelectedFiles([]);
                setFileInputKey((seed) => seed + 1);
                toast.success("Images uploaded", {
                  description: `${uploadedUrls.length} image(s) uploaded and ready for mapping.`,
                });
              }

              if (failedUploads.length > 0) {
                const message =
                  failedUploads.length === 1
                    ? (failedUploads[0] ?? "Image upload failed.")
                    : `${failedUploads.length} image upload(s) failed.`;
                setUploadError(message);
                toast.error("Upload completed with errors", {
                  description: message,
                });
              }
            } finally {
              setIsUploading(false);
            }
          }}
        >
          <UploadCloud size={14} />
          {isUploading ? "Uploading..." : "Upload images"}
        </button>
      </div>
      <p>
        Tip: focus this field and press Ctrl+V (Cmd+V on Mac) to add copied
        image(s) from clipboard.
      </p>
      {queuedImagePreviews.length > 0 ? (
        <div className="rounded-md border border-border/50 bg-muted/20 p-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Queue Preview
            </p>
            <button
              type="button"
              className="admin-button h-8 px-2"
              disabled={disabled || isUploading}
              onClick={clearQueue}
            >
              Clear queue
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {queuedImagePreviews.slice(0, 8).map((preview, index) => (
              <div
                key={`${preview.file.name}-${preview.file.size}-${preview.file.lastModified}-${index}`}
                className="relative"
              >
                <img
                  src={preview.previewUrl}
                  alt={`Queued image ${index + 1}`}
                  className="h-14 w-14 rounded-md border border-border/60 object-cover"
                  loading="lazy"
                />
                <button
                  type="button"
                  className="absolute -right-1 -top-1 inline-flex h-5 w-5 items-center justify-center rounded-md border border-border/70 bg-background text-[10px] font-semibold text-foreground"
                  disabled={disabled || isUploading}
                  onClick={() => removeQueuedAtIndex(index)}
                  aria-label={`Remove queued image ${index + 1}`}
                  title="Remove image"
                >
                  x
                </button>
              </div>
            ))}
          </div>
          {queuedImagePreviews.length > 8 ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              +{queuedImagePreviews.length - 8} more image(s)
            </p>
          ) : null}
        </div>
      ) : null}
      {selectedSummary ? <p>{selectedSummary}</p> : null}
      {uploadError ? (
        <p className="text-xs text-destructive">{uploadError}</p>
      ) : null}
    </div>
  );
}
