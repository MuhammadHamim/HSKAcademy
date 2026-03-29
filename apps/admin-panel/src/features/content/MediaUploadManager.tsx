import { useState } from "react";
import { uploadMedia } from "@repo/queries";
import { FileField, GenericForm } from "@repo/forms";
import { z } from "zod";
import { formatFileSize, toErrorMessage } from "@/features/content/shared/helpers";
import { useAdminToastStore } from "@/stores/admin-toast-store";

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
  const successToast = useAdminToastStore((state) => state.success);
  const errorToast = useAdminToastStore((state) => state.error);
  const infoToast = useAdminToastStore((state) => state.info);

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
              errorToast("Upload blocked", message);
              return;
            }

            try {
              setIsUploading(true);
              infoToast("Uploading audio", "Compressing and transferring audio file.");
              const result = await uploadMedia(values.file, accessToken, {
                mediaType: "audio",
                source: "admin-panel",
                purpose: "media-upload-manager",
              });
              setUploadResult(JSON.stringify(result, null, 2));
              successToast(
                "Audio uploaded",
                `Stored in ${result.folder} (${formatFileSize(result.bytes)}).`,
              );
            } catch (error) {
              const message = toErrorMessage(error);
              setUploadResult(message);
              errorToast("Audio upload failed", message);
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
            <button type="submit" className="button primary" disabled={isUploading}>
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
