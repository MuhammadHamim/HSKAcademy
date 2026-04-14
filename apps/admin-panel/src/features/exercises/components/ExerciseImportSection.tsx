import { useMemo, useState } from "react";
import {
  CheckboxField,
  FileField,
  GenericForm,
  TextareaField,
} from "@repo/forms";
import type { ExerciseType, ICourse, ILesson } from "@repo/types";
import { AdminCard } from "@/components/admin/PageScaffold";
import {
  copyText,
  createBaseImportPayload,
  EXERCISE_TYPES,
  extractImportItems,
  getExerciseImportExampleByType,
  parseJsonObject,
  readImportJsonText,
  stringifyPrettyJson,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import {
  defaultExerciseType,
  importExercisesSchema,
  type ImportExercisesValues,
} from "@/features/exercises/schemas";
import { importAdminLessonContentData } from "@/features/content/services/admin-import-export-data.service";

type ExerciseImportSectionProps = {
  accessToken: string;
  selectedCourse?: ICourse;
  selectedLesson?: ILesson;
  onImported: () => Promise<void> | void;
};

export function ExerciseImportSection({
  accessToken,
  selectedCourse,
  selectedLesson,
  onImported,
}: ExerciseImportSectionProps) {
  const [templateType, setTemplateType] =
    useState<ExerciseType>(defaultExerciseType);
  const [importResult, setImportResult] = useState("");
  const [importFormSeed, setImportFormSeed] = useState(0);

  const selectedImportExample = useMemo(
    () => getExerciseImportExampleByType(templateType),
    [templateType],
  );

  return (
    <AdminCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-foreground">
            Import Exercises (JSON)
          </h3>
          <p className="text-sm text-muted-foreground">
            Import is isolated here so create/edit forms stay focused.
          </p>
        </div>
        <button
          type="button"
          className="admin-button"
          onClick={async () => {
            await copyText(stringifyPrettyJson(selectedImportExample));
          }}
        >
          Copy Current Type Template
        </button>
      </div>

      {!selectedCourse || !selectedLesson ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Select course and lesson from the scope card before importing.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {EXERCISE_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className={`admin-button ${
              templateType === type ? "admin-button-primary" : ""
            }`}
            onClick={() => setTemplateType(type)}
          >
            {type}
          </button>
        ))}
      </div>

      <pre className="max-h-72 overflow-auto rounded-md border border-border/60 bg-background p-3 text-xs text-muted-foreground">
        {stringifyPrettyJson(selectedImportExample)}
      </pre>

      <GenericForm<ImportExercisesValues>
        key={`import-exercises-${importFormSeed}-${selectedLesson?._id ?? "none"}-${templateType}`}
        schema={importExercisesSchema}
        initialValues={{
          dryRun: false,
          payloadText: stringifyPrettyJson(selectedImportExample),
          payloadFile: null,
        }}
        onSubmit={async (values) => {
          try {
            if (!selectedCourse || !selectedLesson) {
              throw new Error("Please select course and lesson first");
            }

            const text = await readImportJsonText(
              values.payloadText,
              values.payloadFile,
            );
            const parsed = parseJsonObject(text);
            const items = extractImportItems(parsed);

            const payload = createBaseImportPayload(
              "exercises",
              selectedCourse,
              selectedLesson,
              items,
              values.dryRun,
            );

            const response = await importAdminLessonContentData(
              "exercises",
              payload,
              accessToken,
            );

            setImportResult(stringifyPrettyJson(response));
            setImportFormSeed((seed) => seed + 1);
            await onImported();
          } catch (error) {
            setImportResult(toErrorMessage(error));
          }
        }}
      >
        <div className="space-y-3">
          <CheckboxField<ImportExercisesValues> name="dryRun" label="Dry Run" />
          <FileField<ImportExercisesValues>
            name="payloadFile"
            label="Upload JSON File"
            accept="application/json,.json"
          />
          <TextareaField<ImportExercisesValues>
            name="payloadText"
            label="Or Paste JSON"
            rows={14}
          />
          <button
            type="submit"
            className="admin-button admin-button-primary"
            disabled={!selectedCourse || !selectedLesson}
          >
            Import Exercises
          </button>
        </div>
      </GenericForm>

      {importResult ? (
        <pre className="max-h-56 overflow-auto rounded-md border border-border/60 bg-background p-3 text-xs text-muted-foreground">
          {importResult}
        </pre>
      ) : null}
    </AdminCard>
  );
}
