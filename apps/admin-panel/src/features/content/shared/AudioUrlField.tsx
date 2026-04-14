import { useMemo, useState } from "react";
import {
  TextField,
  FORM_DESCRIPTION_STYLES,
  FORM_INPUT_BASE_STYLES,
  FORM_INPUT_SIZE_STYLES,
  FORM_LABEL_STYLES,
} from "@repo/forms";
import { cn } from "@repo/utils";
import type { FieldValues, Path } from "react-hook-form";
import { useFormContext, useWatch } from "react-hook-form";
import { UploadCloud } from "lucide-react";
import { toast } from "sonner";
import {
  formatFileSize,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import {
  synthesizeAdminAudioData,
  uploadAdminMediaData,
} from "@/features/content/services/admin-media-data.service";

type AudioInputMode = "upload" | "url";

type AudioTtsOptions<TValues extends FieldValues> = {
  textPath: Path<TValues>;
  purpose: string;
  source?: string;
  voice?: string;
  rate?: string;
  volume?: string;
  pitch?: string;
};

type AudioUrlFieldProps<TValues extends FieldValues> = {
  name: Path<TValues>;
  label: string;
  accessToken: string;
  placeholder?: string;
  className?: string;
  description?: string;
  tts?: AudioTtsOptions<TValues>;
};

export function AudioUrlField<TValues extends FieldValues>({
  name,
  label,
  accessToken,
  placeholder,
  className,
  description,
  tts,
}: AudioUrlFieldProps<TValues>) {
  const {
    control,
    setValue,
    register,
    formState: { errors },
  } = useFormContext<TValues>();
  const currentBoundValue = useWatch({ control, name });
  const ttsSourceValue = useWatch({ control, name: tts?.textPath ?? name });
  const currentUrl =
    typeof currentBoundValue === "string" ? currentBoundValue.trim() : "";
  const ttsText =
    tts && typeof ttsSourceValue === "string" ? ttsSourceValue.trim() : "";
  const [mode, setMode] = useState<AudioInputMode>(() =>
    currentUrl ? "url" : "upload",
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [synthesisError, setSynthesisError] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const fieldError = errors[name];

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
              setSynthesisError("");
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
              setSynthesisError("");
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
                  toast.error("Upload blocked", {
                    description: message,
                  });
                  return;
                }

                setIsUploading(true);
                setUploadError("");
                toast.info("Uploading audio", {
                  description: "Processing and optimizing audio file.",
                });
                const response = await uploadAdminMediaData(
                  selectedFile,
                  accessToken,
                  {
                    mediaType: "audio",
                    source: "admin-panel",
                    purpose: label,
                  },
                );
                setValue(name, response.url as TValues[Path<TValues>], {
                  shouldDirty: true,
                  shouldValidate: true,
                });
                setSelectedFile(null);
                setFileInputKey((seed) => seed + 1);
                toast.success("Audio uploaded", {
                  description: `Bound to field from ${response.folder} (${formatFileSize(response.bytes)}).`,
                });
              } catch (error) {
                const message = toErrorMessage(error);
                setUploadError(message);
                toast.error("Audio upload failed", {
                  description: message,
                });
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

      {tts ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="admin-button h-10 w-full gap-2 sm:w-auto"
            disabled={isSynthesizing || !ttsText}
            onClick={async () => {
              try {
                if (!ttsText) {
                  const message = "Enter Chinese text before generating audio";
                  setSynthesisError(message);
                  toast.error("Generation blocked", {
                    description: message,
                  });
                  return;
                }

                setIsSynthesizing(true);
                setSynthesisError("");
                toast.info("Generating audio", {
                  description:
                    "Creating speech audio and storing it in Cloudinary.",
                });

                const response = await synthesizeAdminAudioData(
                  {
                    text: ttsText,
                    source: tts.source ?? "admin-panel",
                    purpose: tts.purpose,
                    voice: tts.voice,
                    rate: tts.rate,
                    volume: tts.volume,
                    pitch: tts.pitch,
                  },
                  accessToken,
                );

                setValue(name, response.url as TValues[Path<TValues>], {
                  shouldDirty: true,
                  shouldValidate: true,
                });
                setMode("url");

                toast.success("Audio generated", {
                  description: `Created in ${response.folder} (${formatFileSize(response.bytes)}).`,
                });
              } catch (error) {
                const message = toErrorMessage(error);
                setSynthesisError(message);
                toast.error("Audio generation failed", {
                  description: message,
                });
              } finally {
                setIsSynthesizing(false);
              }
            }}
          >
            {isSynthesizing ? "Generating..." : "Generate & Bind"}
          </button>
          <p className={FORM_DESCRIPTION_STYLES}>
            Generates audio from the linked Chinese text field.
          </p>
        </div>
      ) : null}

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
      {synthesisError ? (
        <p className="text-xs text-destructive">{synthesisError}</p>
      ) : null}
    </div>
  );
}
