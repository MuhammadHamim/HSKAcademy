import { useMemo, useState } from "react";
import {
  TextField,
  FORM_DESCRIPTION_STYLES,
  FORM_INPUT_BASE_STYLES,
  FORM_INPUT_SIZE_STYLES,
  FORM_LABEL_STYLES,
} from "@repo/forms";
import { uploadMedia } from "@repo/queries";
import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext, useWatch } from "react-hook-form";
import { UploadCloud } from "lucide-react";
import {
  formatFileSize,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { useAdminToastStore } from "@/stores/admin-toast-store";

type AudioInputMode = "upload" | "url";

type AudioUrlFieldProps<TValues extends FieldValues> = {
  name: Path<TValues>;
  label: string;
  accessToken: string;
  placeholder?: string;
  className?: string;
  description?: string;
};

export function AudioUrlField<TValues extends FieldValues>({
  name,
  label,
  accessToken,
  placeholder,
  className,
  description,
}: AudioUrlFieldProps<TValues>) {
  const {
    control,
    setValue,
    register,
    formState: { errors },
  } = useFormContext<TValues>();
  const currentBoundValue = useWatch({ control, name });
  const currentUrl =
    typeof currentBoundValue === "string" ? currentBoundValue.trim() : "";
  const [mode, setMode] = useState<AudioInputMode>(() =>
    currentUrl ? "url" : "upload",
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const fieldError = errors[name];
  const successToast = useAdminToastStore((state) => state.success);
  const errorToast = useAdminToastStore((state) => state.error);
  const infoToast = useAdminToastStore((state) => state.info);

  const fileInputId = useMemo(
    () => `${String(name).replace(/\./g, "-")}-audio-file`,
    [name],
  );

  return (
    <div className={cn("space-y-1", className)}>
      <label className={FORM_LABEL_STYLES}>{label}</label>

      <div
        className={cn(
          "grid grid-cols-1 items-start gap-2 sm:items-center",
          mode === "upload"
            ? "sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            : "sm:grid-cols-[auto_minmax(0,1fr)]",
        )}
      >
        <div className="inline-flex w-full rounded-md border border-input bg-muted/30 p-1 sm:w-auto">
          <button
            type="button"
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              mode === "upload"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => {
              setMode("upload");
              setUploadError("");
            }}
          >
            Upload
          </button>
          <button
            type="button"
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              mode === "url"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => {
              setMode("url");
              setUploadError("");
            }}
          >
            URL
          </button>
        </div>

        {mode === "url" ? (
          <input
            type="url"
            placeholder={placeholder ?? "https://..."}
            className={cn(FORM_INPUT_BASE_STYLES, FORM_INPUT_SIZE_STYLES.md)}
            {...register(name)}
          />
        ) : (
          <input
            key={fileInputKey}
            id={fileInputId}
            type="file"
            accept="audio/*"
            className={cn(FORM_INPUT_BASE_STYLES, FORM_INPUT_SIZE_STYLES.md)}
            onChange={(event) => {
              setSelectedFile(event.target.files?.[0] ?? null);
              setUploadError("");
            }}
          />
        )}

        {mode === "upload" ? (
          <button
            type="button"
            className="admin-button h-10 w-full gap-2 sm:w-auto"
            disabled={isUploading || !(selectedFile instanceof File)}
            onClick={async () => {
              try {
                if (!(selectedFile instanceof File)) {
                  const message = "Select an audio file before uploading";
                  setUploadError(message);
                  errorToast("Upload blocked", message);
                  return;
                }

                setIsUploading(true);
                setUploadError("");
                infoToast(
                  "Uploading audio",
                  "Processing and optimizing audio file.",
                );
                const response = await uploadMedia(selectedFile, accessToken, {
                  mediaType: "audio",
                  source: "admin-panel",
                  purpose: label,
                });
                setValue(name, response.url as TValues[Path<TValues>], {
                  shouldDirty: true,
                  shouldValidate: true,
                });
                setSelectedFile(null);
                setFileInputKey((seed) => seed + 1);
                successToast(
                  "Audio uploaded",
                  `Bound to field from ${response.folder} (${formatFileSize(response.bytes)}).`,
                );
              } catch (error) {
                const message = toErrorMessage(error);
                setUploadError(message);
                errorToast("Audio upload failed", message);
              } finally {
                setIsUploading(false);
              }
            }}
          >
            <UploadCloud size={14} />
            {isUploading ? "Uploading..." : "Upload & Bind"}
          </button>
        ) : null}
      </div>

      {selectedFile && mode === "upload" ? (
        <p className={FORM_DESCRIPTION_STYLES}>{selectedFile.name}</p>
      ) : null}
      {description ? (
        <p className={FORM_DESCRIPTION_STYLES}>{description}</p>
      ) : null}
      {currentUrl ? (
        <p className={cn(FORM_DESCRIPTION_STYLES, "break-all")}>
          Current URL: {currentUrl}
        </p>
      ) : null}
      {fieldError ? (
        <p className="text-xs text-destructive">
          {fieldError.message as string}
        </p>
      ) : null}
      {uploadError ? (
        <p className="text-xs text-destructive">{uploadError}</p>
      ) : null}
    </div>
  );
}
