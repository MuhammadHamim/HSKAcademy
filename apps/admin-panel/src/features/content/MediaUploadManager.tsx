import { useState } from "react";
import { uploadMedia } from "@repo/queries";
import { FileField, GenericForm } from "@repo/forms";
import { z } from "zod";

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

  return (
    <section>
      <h2>Audio Upload (Cloudinary)</h2>
      <div className="card list">
        <GenericForm<MediaUploadFormValues>
          schema={mediaUploadSchema}
          initialValues={{ file: null }}
          onSubmit={async (values) => {
            if (!(values.file instanceof File)) {
              setUploadResult("Please select an audio file");
              return;
            }

            try {
              const result = await uploadMedia(values.file, accessToken);
              setUploadResult(JSON.stringify(result, null, 2));
            } catch (error) {
              setUploadResult(
                error instanceof Error ? error.message : "Upload failed",
              );
            }
          }}
        >
          <div className="list">
            <FileField<MediaUploadFormValues>
              name="file"
              label="Audio file"
              accept="audio/*"
            />
            <button type="submit" className="button primary">
              Upload Audio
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
