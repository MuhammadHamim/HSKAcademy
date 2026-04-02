import { useMemo, useState } from "react";
import { uploadMedia } from "@repo/queries";
import { UploadCloud } from "lucide-react";
import {
  formatFileSize,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { useAdminToastStore } from "@/stores/admin-toast-store";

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
  const successToast = useAdminToastStore((state) => state.success);
  const errorToast = useAdminToastStore((state) => state.error);
  const infoToast = useAdminToastStore((state) => state.info);

  const selectedSummary = useMemo(() => {
    if (selectedFiles.length === 0) {
      return "";
    }

    const totalBytes = selectedFiles.reduce((sum, file) => sum + file.size, 0);
    return `${selectedFiles.length} file(s) selected • ${formatFileSize(totalBytes)}`;
  }, [selectedFiles]);

  return (
    <div className="space-y-1 rounded-md border border-border/50 bg-background p-2 text-xs text-muted-foreground">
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
                errorToast("Upload blocked", message);
                return;
              }

              setIsUploading(true);
              setUploadError("");
              infoToast(
                "Uploading images",
                `Uploading ${selectedFiles.length} file(s) in sequence.`,
              );

              const uploadedUrls: string[] = [];
              const failedUploads: string[] = [];

              for (const file of selectedFiles) {
                try {
                  const response = await uploadMedia(file, accessToken, {
                    mediaType: "image",
                    source: "admin-panel",
                    purpose: label,
                  });
                  uploadedUrls.push(response.url);
                } catch (error) {
                  failedUploads.push(`${file.name}: ${toErrorMessage(error)}`);
                }
              }

              if (uploadedUrls.length > 0) {
                onUploaded(uploadedUrls);
                setSelectedFiles([]);
                setFileInputKey((seed) => seed + 1);
                successToast(
                  "Images uploaded",
                  `${uploadedUrls.length} image(s) uploaded and ready for mapping.`,
                );
              }

              if (failedUploads.length > 0) {
                const message =
                  failedUploads.length === 1
                    ? (failedUploads[0] ?? "Image upload failed.")
                    : `${failedUploads.length} image upload(s) failed.`;
                setUploadError(message);
                errorToast("Upload completed with errors", message);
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
      {selectedSummary ? <p>{selectedSummary}</p> : null}
      {uploadError ? (
        <p className="text-xs text-destructive">{uploadError}</p>
      ) : null}
    </div>
  );
}
