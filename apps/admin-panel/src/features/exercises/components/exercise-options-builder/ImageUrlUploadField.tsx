import { useState } from "react";
import { uploadMedia } from "@repo/queries";
import { UploadCloud } from "lucide-react";
import { formatFileSize, toErrorMessage } from "@/features/content/shared/helpers";
import { useAdminToastStore } from "@/stores/admin-toast-store";

type ImageUrlUploadFieldProps = {
  label: string;
  value: string;
  accessToken: string;
  onChange: (value: string) => void;
};

export function ImageUrlUploadField({
  label,
  value,
  accessToken,
  onChange,
}: ImageUrlUploadFieldProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const successToast = useAdminToastStore((state) => state.success);
  const errorToast = useAdminToastStore((state) => state.error);
  const infoToast = useAdminToastStore((state) => state.info);

  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <span>{label}</span>
      <input
        type="url"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="https://..."
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
      />
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <input
          key={fileInputKey}
          type="file"
          accept="image/*"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground"
          onChange={(event) => {
            setSelectedFile(event.target.files?.[0] ?? null);
            setUploadError("");
          }}
        />
        <button
          type="button"
          className="admin-button h-10 w-full gap-2 lg:w-auto"
          disabled={isUploading || !(selectedFile instanceof File)}
          onClick={async () => {
            try {
              if (!(selectedFile instanceof File)) {
                const message = "Select an image file before uploading.";
                setUploadError(message);
                errorToast("Upload blocked", message);
                return;
              }

              setIsUploading(true);
              setUploadError("");
              infoToast("Uploading image", "Resizing and compressing image for storage efficiency.");
              const response = await uploadMedia(selectedFile, accessToken, {
                mediaType: "image",
                source: "admin-panel",
                purpose: label,
              });
              onChange(response.url);
              setSelectedFile(null);
              setFileInputKey((seed) => seed + 1);
              successToast(
                "Image uploaded",
                `Stored in ${response.folder} (${formatFileSize(response.bytes)}).`,
              );
            } catch (error) {
              const message = toErrorMessage(error);
              setUploadError(message);
              errorToast("Image upload failed", message);
            } finally {
              setIsUploading(false);
            }
          }}
        >
          <UploadCloud size={14} />
          {isUploading ? "Uploading..." : "Upload image"}
        </button>
      </div>
      {uploadError ? (
        <p className="text-xs text-destructive">{uploadError}</p>
      ) : null}
    </div>
  );
}
