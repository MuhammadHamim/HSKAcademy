import { useState } from "react";
import { FileField, GenericForm } from "@repo/forms";
import { uploadMedia } from "@repo/queries";
import { UploadCloud } from "lucide-react";
import { z } from "zod";
import {
  copyText,
  formatFileSize,
  stringifyPrettyJson,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { useAdminToastStore } from "@/stores/admin-toast-store";

type AudioUploadCardProps = {
  accessToken: string;
  title?: string;
  description?: string;
  onUploaded?: (url: string) => void;
};

const uploadSchema = z.object({
  file: z
    .custom<File | null>((value) => value instanceof File, {
      message: "Please select an audio file",
    })
    .nullable(),
});

type UploadFormValues = z.infer<typeof uploadSchema>;

export function AudioUploadCard({
  accessToken,
  title = "Audio Upload (Cloudinary)",
  description = "Upload an audio file and paste the generated URL into any audio field.",
  onUploaded,
}: AudioUploadCardProps) {
  const [result, setResult] = useState<string>("");
  const [uploadedUrl, setUploadedUrl] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);
  const successToast = useAdminToastStore((state) => state.success);
  const errorToast = useAdminToastStore((state) => state.error);
  const infoToast = useAdminToastStore((state) => state.info);

  return (
    <div className="admin-subtle-card space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      <GenericForm<UploadFormValues>
        schema={uploadSchema}
        initialValues={{ file: null }}
        onSubmit={async (values) => {
          try {
            if (!(values.file instanceof File)) {
              const message = "Please select an audio file";
              setResult(message);
              errorToast("Upload blocked", message);
              return;
            }

            setIsUploading(true);
            infoToast(
              "Uploading audio",
              "Compression and Cloudinary optimization in progress.",
            );
            const response = await uploadMedia(values.file, accessToken, {
              mediaType: "audio",
              source: "admin-panel",
              purpose: title,
            });
            setUploadedUrl(response.url);
            setResult(stringifyPrettyJson(response));
            onUploaded?.(response.url);
            successToast(
              "Audio uploaded",
              `Stored in ${response.folder} (${formatFileSize(response.bytes)}).`,
            );
          } catch (error) {
            const message = toErrorMessage(error);
            setResult(message);
            errorToast("Audio upload failed", message);
          } finally {
            setIsUploading(false);
          }
        }}
      >
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <FileField<UploadFormValues>
            name="file"
            label="Audio file"
            accept="audio/*"
          />
          <button
            type="submit"
            className="admin-button admin-button-primary h-10 w-full gap-2 lg:w-auto"
            disabled={isUploading}
          >
            <UploadCloud size={14} />
            {isUploading ? "Uploading..." : "Upload"}
          </button>
        </div>
      </GenericForm>

      {uploadedUrl ? (
        <div className="rounded-md border border-primary/30 bg-primary/10 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Uploaded URL
          </p>
          <p className="mt-1 break-all text-sm text-foreground">
            {uploadedUrl}
          </p>
          <button
            type="button"
            className="admin-button mt-2"
            onClick={async () => {
              try {
                await copyText(uploadedUrl);
                successToast("Copied", "Uploaded URL copied to clipboard.");
              } catch {
                errorToast(
                  "Copy failed",
                  "Clipboard copy is not available in this browser.",
                );
              }
            }}
          >
            Copy URL
          </button>
        </div>
      ) : null}

      {result ? (
        <pre className="max-h-48 overflow-auto rounded-md border border-border/60 bg-background p-3 text-xs text-muted-foreground">
          {result}
        </pre>
      ) : null}
    </div>
  );
}
