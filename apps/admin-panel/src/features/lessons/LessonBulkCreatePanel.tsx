import { useMemo, useState } from "react";
import { FieldArray, GenericForm, SelectField, TextField } from "@repo/forms";
import { createLesson } from "@repo/queries";
import { Plus, Trash2 } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { z } from "zod";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { LivePinyinAutoFill } from "@/features/content/shared/LivePinyinSync";
import { PasteFormatModal } from "@/features/content/shared/PasteFormatModal";
import type { SelectOption } from "@/features/content/shared/helpers";
import { toErrorMessage } from "@/features/content/shared/helpers";
import { runCrudActionToast } from "@/lib/toast-feedback";
import {
  analyzeLessonBulkPasteJson,
  buildLessonBulkItemsFromJson,
  LESSON_BULK_JSON_FORMAT_EXAMPLE,
} from "./lessonBulkAutoFill";

const lessonBulkFormItemSchema = z.object({
  course: z.string().trim().min(1),
  slug: z.string().trim().min(1),
  type: z.enum(["standard", "workbook"]).default("standard"),
  titleZh: z.string().trim().min(1),
  titlePinyin: z.string().trim().default(""),
  titleEn: z.string().trim().min(1),
  listeningAudioUrl: z.string().trim().url().or(z.literal("")).default(""),
  order: z.coerce.number().int().min(1),
});

const lessonBulkCreateSchema = z.object({
  items: z.array(lessonBulkFormItemSchema).min(1),
});

type LessonBulkCreateValues = z.infer<typeof lessonBulkCreateSchema>;

type LessonBulkAutoFillControlsProps = {
  defaultCourseId: string;
  disabled: boolean;
  onStatus: (message: string) => void;
};

function LessonBulkAutoFillControls({
  defaultCourseId,
  disabled,
  onStatus,
}: LessonBulkAutoFillControlsProps) {
  const { getValues, setValue } = useFormContext<LessonBulkCreateValues>();
  const [pasteText, setPasteText] = useState("");
  const [appendMode, setAppendMode] = useState(false);

  const preview = useMemo(
    () => analyzeLessonBulkPasteJson(pasteText),
    [pasteText],
  );

  const handleAutoFill = () => {
    try {
      const items = buildLessonBulkItemsFromJson(pasteText, {
        defaultCourseId,
      });

      if (items.length === 0) {
        throw new Error("No lesson items found. Paste valid JSON first.");
      }

      const existing = getValues("items") ?? [];
      const merged = appendMode
        ? [...existing, ...items].map((item, index) => ({
            ...item,
            order: index + 1,
          }))
        : items;

      setValue("items", merged, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });

      onStatus(
        `Auto-filled ${items.length} lesson row(s)${appendMode ? " and appended to existing rows" : ""}.`,
      );
    } catch (error) {
      onStatus(toErrorMessage(error));
    }
  };

  return (
    <div className="space-y-3 rounded-md border border-border/50 bg-muted/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-foreground">
            Paste Lessons JSON
          </h4>
          <p className="text-xs text-muted-foreground">
            Paste strict JSON with lesson items, then click Auto Fill to load
            rows for bulk creation.
          </p>
        </div>

        <PasteFormatModal
          title="Lesson Bulk JSON Format"
          description="Use strict JSON to auto-fill lesson rows for bulk creation."
          formatExample={LESSON_BULK_JSON_FORMAT_EXAMPLE}
          triggerLabel="View JSON Format"
          aiPromptPrefix="Return valid JSON only (no markdown, no comments). Follow this exact schema:"
        />
      </div>

      <textarea
        value={pasteText}
        onChange={(event) => setPasteText(event.target.value)}
        rows={10}
        placeholder={LESSON_BULK_JSON_FORMAT_EXAMPLE}
        className="h-64 w-full rounded-md border border-border/60 bg-white/90 px-3 py-2 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
        disabled={disabled}
      />

      <div className="rounded-md border border-border/50 bg-background/70 p-3 text-xs text-muted-foreground">
        <p>Preview: {preview.items.length} lesson item(s) parsed from JSON.</p>
        {preview.errorMessage ? (
          <p className="mt-1 text-destructive">{preview.errorMessage}</p>
        ) : preview.items.length > 0 ? (
          <p className="mt-1 text-emerald-700">JSON looks valid.</p>
        ) : null}
      </div>

      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input
          type="checkbox"
          checked={appendMode}
          onChange={(event) => setAppendMode(event.target.checked)}
          disabled={disabled}
        />
        Append to existing lesson rows instead of replacing current rows
      </label>

      <button
        type="button"
        className="admin-button"
        onClick={handleAutoFill}
        disabled={disabled}
      >
        Auto Fill Lessons
      </button>
    </div>
  );
}

type LessonBulkCreatePanelProps = {
  accessToken: string;
  defaultCourseId: string;
  courseOptions: SelectOption[];
  disabled?: boolean;
  onStatus: (message: string) => void;
  onCreated: (createdCount: number) => Promise<void>;
};

export function LessonBulkCreatePanel({
  accessToken,
  defaultCourseId,
  courseOptions,
  disabled = false,
  onStatus,
  onCreated,
}: LessonBulkCreatePanelProps) {
  const [formSeed, setFormSeed] = useState(0);

  return (
    <GenericForm<LessonBulkCreateValues>
      key={`lesson-bulk-form-${defaultCourseId}-${formSeed}`}
      schema={lessonBulkCreateSchema}
      initialValues={{
        items: [
          {
            course: defaultCourseId,
            slug: "",
            type: "standard",
            titleZh: "",
            titlePinyin: "",
            titleEn: "",
            listeningAudioUrl: "",
            order: 1,
          },
        ],
      }}
      onSubmit={async (values) => {
        try {
          await runCrudActionToast(
            async () => {
              for (const item of values.items) {
                const payload = {
                  course: item.course,
                  slug: item.slug,
                  type: item.type,
                  titleZh: item.titleZh,
                  titlePinyin: item.titlePinyin,
                  titleEn: item.titleEn,
                  listeningAudioUrl: item.listeningAudioUrl.trim() || undefined,
                  order: item.order,
                };

                await createLesson(payload, accessToken);
              }
            },
            {
              action: "create",
              loadingTitle: "Creating lessons",
              loadingDescription: "Creating lesson rows in bulk...",
              successTitle: "Lessons created",
              successDescription: `${values.items.length} lesson(s) created successfully.`,
              errorTitle: "Lesson bulk create failed",
              errorDescription: (error) => toErrorMessage(error),
            },
          );

          await onCreated(values.items.length);
          onStatus(`${values.items.length} lesson(s) created successfully.`);
          setFormSeed((seed) => seed + 1);
        } catch (error) {
          onStatus(toErrorMessage(error));
        }
      }}
    >
      <LessonBulkAutoFillControls
        defaultCourseId={defaultCourseId}
        disabled={disabled}
        onStatus={onStatus}
      />

      <FieldArray<LessonBulkCreateValues> name={"items" as const}>
        {(lessonArray) => (
          <div className="space-y-4">
            {lessonArray.fields.map((field, index) => (
              <div
                key={field.id}
                className="rounded-md border border-border/50 bg-card/60 p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-foreground">
                    Lesson #{index + 1}
                  </h4>
                  <button
                    type="button"
                    className="admin-button h-8 w-full px-2 sm:w-auto"
                    onClick={() => lessonArray.remove(index)}
                    disabled={disabled || lessonArray.fields.length === 1}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="admin-form-grid">
                  <SelectField<LessonBulkCreateValues>
                    name={`items.${index}.course` as never}
                    label="Course"
                    options={courseOptions}
                    placeholder="Select course"
                    className="xl:col-span-4"
                  />
                  <TextField<LessonBulkCreateValues>
                    name={`items.${index}.slug` as never}
                    label="Slug"
                    className="xl:col-span-3"
                  />
                  <SelectField<LessonBulkCreateValues>
                    name={`items.${index}.type` as never}
                    label="Type"
                    options={[
                      { value: "standard", label: "Standard" },
                      { value: "workbook", label: "Workbook" },
                    ]}
                    className="xl:col-span-3"
                  />
                  <TextField<LessonBulkCreateValues>
                    name={`items.${index}.order` as never}
                    type="number"
                    label="Order"
                    className="xl:col-span-2"
                  />
                  <TextField<LessonBulkCreateValues>
                    name={`items.${index}.titleEn` as never}
                    label="Title EN"
                    className="xl:col-span-4"
                  />
                  <TextField<LessonBulkCreateValues>
                    name={`items.${index}.titleZh` as never}
                    label="Title ZH"
                    className="xl:col-span-4"
                  />
                  <TextField<LessonBulkCreateValues>
                    name={`items.${index}.titlePinyin` as never}
                    label="Title Pinyin"
                    className="xl:col-span-4"
                  />
                  <AudioUrlField<LessonBulkCreateValues>
                    name={`items.${index}.listeningAudioUrl` as never}
                    label="Listening Audio (Lesson-wide)"
                    accessToken={accessToken}
                    className="xl:col-span-12"
                    description="Upload once and reuse in learner Listening exercises for this lesson."
                  />
                </div>

                <LivePinyinAutoFill<LessonBulkCreateValues>
                  sourceName={`items.${index}.titleZh` as never}
                  targetName={`items.${index}.titlePinyin` as never}
                />
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="admin-button gap-2"
                onClick={() => {
                  lessonArray.append({
                    course: defaultCourseId,
                    slug: "",
                    type: "standard",
                    titleZh: "",
                    titlePinyin: "",
                    titleEn: "",
                    listeningAudioUrl: "",
                    order: lessonArray.fields.length + 1,
                  });
                }}
                disabled={disabled}
              >
                <Plus size={14} /> Add Lesson Row
              </button>
              <button
                type="submit"
                className="admin-button admin-button-primary"
                disabled={disabled}
              >
                Create Lessons in Bulk
              </button>
            </div>
          </div>
        )}
      </FieldArray>
    </GenericForm>
  );
}
