import { useState } from "react";
import { FileField, GenericForm } from "@repo/forms";
import { toast } from "sonner";
import { z } from "zod";
import {
  formatFileSize,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { uploadAdminMediaData } from "@/features/content/services/admin-media-data.service";

type MediaUploadManagerProps = {
  accessToken: string;
};

const mediaUploadSchema = z.object({
  file: z
    .custom<File | null>((value) => value instanceof File, {
      message: "Please select an audio file",
    })
    .nullable(),
});

type MediaUploadFormValues = z.infer<typeof mediaUploadSchema>;

export function MediaUploadManager({ accessToken }: MediaUploadManagerProps) {
  const [uploadResult, setUploadResult] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);

  return (
    <section>
      <h2>Audio Upload (Cloudinary)</h2>
      <div className="card list">
        <GenericForm<MediaUploadFormValues>
          schema={mediaUploadSchema}
          initialValues={{ file: null }}
          onSubmit={async (values) => {
            if (!(values.file instanceof File)) {
              const message = "Please select an audio file";
              setUploadResult(message);
              toast.error("Upload blocked", {
                description: message,
              });
              return;
            }

            try {
              setIsUploading(true);
              toast.info("Uploading audio", {
                description: "Compressing and transferring audio file.",
              });
              const result = await uploadAdminMediaData(
                values.file,
                accessToken,
                {
                  mediaType: "audio",
                  source: "admin-panel",
                  purpose: "media-upload-manager",
                },
              );
              setUploadResult(JSON.stringify(result, null, 2));
              toast.success("Audio uploaded", {
                description: `Stored in ${result.folder} (${formatFileSize(result.bytes)}).`,
              });
            } catch (error) {
              const message = toErrorMessage(error);
              setUploadResult(message);
              toast.error("Audio upload failed", {
                description: message,
              });
            } finally {
              setIsUploading(false);
            }
          }}
        >
          <div className="list">
            <FileField<MediaUploadFormValues>
              name="file"
              label="Audio file"
              accept="audio/*"
            />
            <button
              type="submit"
              className="button primary"
              disabled={isUploading}
            >
              {isUploading ? "Uploading..." : "Upload Audio"}
            </button>
          </div>
        </GenericForm>
        {uploadResult ? (
          <pre className="card" style={{ margin: 0 }}>
            {uploadResult}
          </pre>
        ) : null}
      </div>
    </section>
  );
}
