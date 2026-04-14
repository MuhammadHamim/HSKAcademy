import { useState } from "react";
import type { ImportContentType } from "@repo/types";
import {
  CheckboxField,
  GenericForm,
  SelectField,
  TextField,
  TextareaField,
} from "@repo/forms";
import { z } from "zod";
import {
  exportAdminLessonContentData,
  importAdminLessonContentData,
} from "@/features/content/services/admin-import-export-data.service";

type ImportExportManagerProps = {
  accessToken: string;
};

const importExportSchema = z.object({
  contentType: z.enum(["vocabulary", "reading", "grammar", "exercises"]),
  courseSlug: z.string().min(1),
  lessonOrder: z.coerce.number().int().min(1),
  dryRun: z.boolean().default(true),
  payloadText: z.string().min(2),
});

type ImportExportFormValues = z.infer<typeof importExportSchema>;

export function ImportExportManager({ accessToken }: ImportExportManagerProps) {
  const [formAction, setFormAction] = useState<"import" | "export">("import");
  const [result, setResult] = useState<string>("");

  const initialValues: ImportExportFormValues = {
    contentType: "vocabulary",
    courseSlug: "hsk1",
    lessonOrder: 1,
    dryRun: true,
    payloadText: JSON.stringify(
      {
        schemaVersion: 1,
        courseSlug: "hsk1",
        lessonOrder: 1,
        contentType: "vocabulary",
        dryRun: true,
        items: [],
      },
      null,
      2,
    ),
  };

  return (
    <section>
      <h2>Import / Export</h2>
      <div className="card list">
        <GenericForm<ImportExportFormValues>
          schema={importExportSchema}
          initialValues={initialValues}
          onSubmit={async (values) => {
            try {
              if (formAction === "import") {
                const parsed = JSON.parse(values.payloadText) as Record<
                  string,
                  unknown
                >;

                const payload = {
                  ...parsed,
                  schemaVersion: 1,
                  courseSlug: values.courseSlug,
                  lessonOrder: values.lessonOrder,
                  contentType: values.contentType,
                  dryRun: values.dryRun,
                  items: Array.isArray(parsed.items) ? parsed.items : [],
                };

                const importResult = await importAdminLessonContentData(
                  values.contentType as ImportContentType,
                  payload,
                  accessToken,
                );
                setResult(JSON.stringify(importResult, null, 2));
                return;
              }

              const exported = await exportAdminLessonContentData(
                values.contentType as ImportContentType,
                values.courseSlug,
                values.lessonOrder,
                accessToken,
              );
              setResult(JSON.stringify(exported, null, 2));
            } catch (error) {
              setResult(
                error instanceof Error ? error.message : "Request failed",
              );
            }
          }}
        >
          <div className="toolbar">
            <SelectField<ImportExportFormValues>
              name="contentType"
              options={[
                { value: "vocabulary", label: "Vocabulary" },
                { value: "reading", label: "Reading" },
                { value: "grammar", label: "Grammar" },
                { value: "exercises", label: "Exercises" },
              ]}
            />
            <TextField<ImportExportFormValues>
              name="courseSlug"
              placeholder="course slug"
            />
            <TextField<ImportExportFormValues>
              name="lessonOrder"
              type="number"
              placeholder="lesson order"
            />
            <CheckboxField<ImportExportFormValues>
              name="dryRun"
              label="Dry run"
            />
          </div>

          <TextareaField<ImportExportFormValues>
            name="payloadText"
            rows={16}
            label="Payload JSON"
          />

          <div className="toolbar">
            <button
              type="submit"
              className="button primary"
              onClick={() => {
                setFormAction("import");
              }}
            >
              Run Import
            </button>

            <button
              type="submit"
              className="button"
              onClick={() => {
                setFormAction("export");
              }}
            >
              Export Lesson
            </button>
          </div>
        </GenericForm>

        {result ? (
          <pre className="card" style={{ margin: 0 }}>
            {result}
          </pre>
        ) : null}
      </div>
    </section>
  );
}
