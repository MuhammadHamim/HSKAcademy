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

const groupedPassageExerciseExample = {
  schemaVersion: 1,
  courseSlug: "hsk1",
  lessonOrder: 1,
  contentType: "exercises",
  dryRun: true,
  items: [
    {
      type: "choose-right-answers",
      section: "Reading",
      order: 1,
      title: { zh: "阅读理解", en: "Reading comprehension" },
      questions: [
        {
          order: 1,
          passageZh: "北风和南风为了比赛谁更有能力而吵了起来。",
          passageEn: "The north wind and the south wind argued about who was stronger.",
          questions: [
            {
              order: 1,
              zh: "北风和南风为什么吵起来？",
              en: "Why did they argue?",
              options: [
                { order: "A", zh: "太热了", en: "It was too hot" },
                { order: "B", zh: "有误会", en: "There was a misunderstanding" },
                { order: "C", zh: "都想去北方", en: "They both wanted to go north" },
              ],
              answer: "B",
            },
            {
              order: 2,
              zh: "这个故事告诉我们，做事情必须：",
              en: "The story tells us that we must:",
              options: [
                { order: "A", zh: "多商量", en: "Discuss more" },
                { order: "B", zh: "注意方法", en: "Pay attention to methods" },
                { order: "C", zh: "不怕辛苦", en: "Not fear hard work" },
              ],
              answer: "B",
            },
          ],
        },
      ],
    },
  ],
};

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

          <div className="card" style={{ margin: 0 }}>
            <strong>How to upload grouped reading questions</strong>
            <p>
              Select <code>Exercises</code>, keep <code>dryRun</code> checked
              to validate first, then import JSON. For
              <code> choose-right-answers</code>, put one passage in
              <code>questions[]</code> and put its multiple questions in that
              passage&apos;s nested <code>questions[]</code>. Each nested
              question has its own options and answer.
            </p>
            <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>
              {JSON.stringify(groupedPassageExerciseExample, null, 2)}
            </pre>
            <p>
              After a successful dry run, uncheck <code>dryRun</code> and run
              the import again. Exporting the lesson first is the safest way
              to obtain the exact current JSON shape.
            </p>
          </div>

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
