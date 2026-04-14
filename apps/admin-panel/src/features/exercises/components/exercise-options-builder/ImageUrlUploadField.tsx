import { useEffect, useMemo, useState, type ClipboardEvent } from "react";
import { UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { getImageFilesFromClipboard } from "./clipboardImage";
import {
  formatFileSize,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { uploadAdminMediaData } from "@/features/content/services/admin-media-data.service";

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
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState("");

  useEffect(() => {
    if (!(selectedFile instanceof File)) {
      setSelectedPreviewUrl("");
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setSelectedPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const imagePreviewUrl = useMemo(() => {
    if (selectedPreviewUrl) {
      return selectedPreviewUrl;
    }

    const trimmedValue = value.trim();
    return trimmedValue || "";
  }, [selectedPreviewUrl, value]);

  const hasBoundImage = value.trim().length > 0;

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setFileInputKey((seed) => seed + 1);
    setUploadError("");
  };

  const clearBoundUrl = () => {
    onChange("");
    setUploadError("");
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (isUploading) {
      return;
    }

    const clipboardImages = getImageFilesFromClipboard(event);
    if (clipboardImages.length === 0) {
      return;
    }

    event.preventDefault();
    const firstImage = clipboardImages[0] ?? null;
    if (!(firstImage instanceof File)) {
      return;
    }

    setSelectedFile(firstImage);
    setFileInputKey((seed) => seed + 1);
    setUploadError("");

    const description =
      clipboardImages.length > 1
        ? `${clipboardImages.length} image(s) found. Using ${firstImage.name} (${formatFileSize(firstImage.size)}).`
        : `${firstImage.name} (${formatFileSize(firstImage.size)}) ready to upload.`;

    toast.success("Clipboard image selected", {
      description,
    });
  };

  return (
    <div
      className="space-y-1 text-xs text-muted-foreground"
      onPaste={handlePaste}
    >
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
                toast.error("Upload blocked", {
                  description: message,
                });
                return;
              }

              setIsUploading(true);
              setUploadError("");
              toast.info("Uploading image", {
                description:
                  "Resizing and compressing image for storage efficiency.",
              });
              const response = await uploadAdminMediaData(
                selectedFile,
                accessToken,
                {
                  mediaType: "image",
                  source: "admin-panel",
                  purpose: label,
                },
              );
              onChange(response.url);
              setSelectedFile(null);
              setFileInputKey((seed) => seed + 1);
              toast.success("Image uploaded", {
                description: `Stored in ${response.folder} (${formatFileSize(response.bytes)}).`,
              });
            } catch (error) {
              const message = toErrorMessage(error);
              setUploadError(message);
              toast.error("Image upload failed", {
                description: message,
              });
            } finally {
              setIsUploading(false);
            }
          }}
        >
          <UploadCloud size={14} />
          {isUploading ? "Uploading..." : "Upload image"}
        </button>
      </div>
      <p>
        Tip: focus this field and press Ctrl+V (Cmd+V on Mac) to paste a copied
        image.
      </p>
      {imagePreviewUrl ? (
        <div className="rounded-md border border-border/50 bg-muted/20 p-2">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Preview
          </p>
          <img
            src={imagePreviewUrl}
            alt={`${label} preview`}
            className="h-14 w-14 rounded-md border border-border/60 object-cover"
            loading="lazy"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {selectedFile ? (
              <button
                type="button"
                className="admin-button h-8 px-2"
                disabled={isUploading}
                onClick={clearSelectedFile}
              >
                Remove selected
              </button>
            ) : null}
            {hasBoundImage ? (
              <button
                type="button"
                className="admin-button h-8 px-2"
                disabled={isUploading}
                onClick={clearBoundUrl}
              >
                Clear uploaded
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {selectedFile ? (
        <p>{`${selectedFile.name} • ${formatFileSize(selectedFile.size)}`}</p>
      ) : null}
      {uploadError ? (
        <p className="text-xs text-destructive">{uploadError}</p>
      ) : null}
    </div>
  );
}
