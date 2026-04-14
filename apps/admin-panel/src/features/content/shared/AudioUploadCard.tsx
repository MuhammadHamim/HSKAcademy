import { useState } from "react";
import { FileField, GenericForm } from "@repo/forms";
import { UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import {
  copyText,
  formatFileSize,
  stringifyPrettyJson,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { uploadAdminMediaData } from "@/features/content/services/admin-media-data.service";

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
              toast.error("Upload blocked", {
                description: message,
              });
              return;
            }

            setIsUploading(true);
            toast.info("Uploading audio", {
              description:
                "Compression and Cloudinary optimization in progress.",
            });
            const response = await uploadAdminMediaData(
              values.file,
              accessToken,
              {
                mediaType: "audio",
                source: "admin-panel",
                purpose: title,
              },
            );
            setUploadedUrl(response.url);
            setResult(stringifyPrettyJson(response));
            onUploaded?.(response.url);
            toast.success("Audio uploaded", {
              description: `Stored in ${response.folder} (${formatFileSize(response.bytes)}).`,
            });
          } catch (error) {
            const message = toErrorMessage(error);
            setResult(message);
            toast.error("Audio upload failed", {
              description: message,
            });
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
                toast.success("Copied", {
                  description: "Uploaded URL copied to clipboard.",
                });
              } catch {
                toast.error("Copy failed", {
                  description:
                    "Clipboard copy is not available in this browser.",
                });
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
