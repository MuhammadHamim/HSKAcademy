import { useState } from "react";
import { FileField, GenericForm } from "@repo/forms";
import { uploadMedia } from "@repo/queries";
import { UploadCloud } from "lucide-react";
import { z } from "zod";
import {
  copyText,
  stringifyPrettyJson,
  toErrorMessage,
} from "@/features/content/shared/helpers";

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
              setResult("Please select an audio file");
              return;
            }

            const response = await uploadMedia(values.file, accessToken);
            setUploadedUrl(response.url);
            setResult(stringifyPrettyJson(response));
            onUploaded?.(response.url);
          } catch (error) {
            setResult(toErrorMessage(error));
          }
        }}
      >
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <FileField<UploadFormValues>
            name="file"
            label="Audio file"
            accept="audio/*"
          />
          <button
            type="submit"
            className="admin-button admin-button-primary h-10 w-full gap-2 md:w-auto"
          >
            <UploadCloud size={14} />
            Upload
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
              await copyText(uploadedUrl);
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
