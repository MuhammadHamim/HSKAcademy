import { useState } from "react";
import { uploadMedia } from "@repo/queries";
import { UploadCloud } from "lucide-react";
import { toErrorMessage } from "@/features/content/shared/helpers";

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
      <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto] md:items-end">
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
          className="admin-button h-10 gap-2"
          disabled={isUploading || !(selectedFile instanceof File)}
          onClick={async () => {
            try {
              if (!(selectedFile instanceof File)) {
                setUploadError("Select an image file before uploading.");
                return;
              }

              setIsUploading(true);
              setUploadError("");
              const response = await uploadMedia(selectedFile, accessToken);
              onChange(response.url);
              setSelectedFile(null);
              setFileInputKey((seed) => seed + 1);
            } catch (error) {
              setUploadError(toErrorMessage(error));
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
