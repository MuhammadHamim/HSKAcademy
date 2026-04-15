import { FieldArray, SelectField, TextField } from "@repo/forms";
import { Plus, Trash2 } from "lucide-react";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { LivePinyinSync } from "@/features/content/shared/LivePinyinSync";
import {
  emptyVocabularyItem,
  type CreateVocabularyValues,
} from "@/features/vocabulary/schemas";

type SelectOption = { value: string; label?: string; text?: string };

type VocabularyItemsFormSectionProps = {
  accessToken: string;
  disableMutations: boolean;
  lockStructure?: boolean;
  showAddItemButton?: boolean;
  addItemButtonLabel?: string;
  defaultReadingId?: string;
  readingFieldMode?: "select" | "text";
  readingOptions?: SelectOption[];
  readingOptionsByLessonOrder?: Record<number, SelectOption[]>;
  lessonOrder?: number;
  readingPlaceholder?: string;
  readingDisabled?: boolean;
};

export function VocabularyItemsFormSection({
  accessToken,
  disableMutations,
  lockStructure = false,
  showAddItemButton = true,
  addItemButtonLabel = "Add Vocabulary Row",
  defaultReadingId = "",
  readingFieldMode = "select",
  readingOptions = [],
  readingOptionsByLessonOrder,
  lessonOrder,
  readingPlaceholder = "Use selected scope reading",
  readingDisabled = false,
}: VocabularyItemsFormSectionProps) {
  const structureLocked = disableMutations || lockStructure;
  const scopedReadingOptions =
    typeof lessonOrder === "number" && readingOptionsByLessonOrder
      ? (readingOptionsByLessonOrder[lessonOrder] ?? [])
      : readingOptions;
  const resolvedReadingPlaceholder =
    typeof lessonOrder === "number" && readingOptionsByLessonOrder
      ? scopedReadingOptions.length > 0
        ? readingPlaceholder
        : "No readings in this lesson"
      : readingPlaceholder;

  return (
    <FieldArray<CreateVocabularyValues> name={"items" as const}>
      {(vocabularyArray) => (
        <div className="space-y-4">
          {vocabularyArray.fields.map((field, index) => (
            <div
              key={field.id}
              className="rounded-md border border-border/50 bg-card/60 p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-foreground">
                  Vocabulary #{index + 1}
                </h4>
                <button
                  type="button"
                  className="admin-button h-8 w-full px-2 sm:w-auto"
                  onClick={() => vocabularyArray.remove(index)}
                  disabled={
                    structureLocked || vocabularyArray.fields.length === 1
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="admin-form-grid">
                {readingFieldMode === "select" ? (
                  <SelectField<CreateVocabularyValues>
                    name={`items.${index}.reading` as never}
                    label="Reading (Optional)"
                    options={scopedReadingOptions}
                    placeholder={resolvedReadingPlaceholder}
                    disabled={
                      readingDisabled || scopedReadingOptions.length === 0
                    }
                    className="xl:col-span-4"
                  />
                ) : (
                  <TextField<CreateVocabularyValues>
                    name={`items.${index}.reading` as never}
                    label="Reading Id (Optional)"
                    className="xl:col-span-4"
                  />
                )}
                <TextField<CreateVocabularyValues>
                  name={`items.${index}.titleZh` as never}
                  label="Word ZH"
                  className="xl:col-span-3"
                />
                <TextField<CreateVocabularyValues>
                  name={`items.${index}.pinyin` as never}
                  label="Word Pinyin"
                  className="xl:col-span-3"
                />
                <TextField<CreateVocabularyValues>
                  name={`items.${index}.order` as never}
                  type="number"
                  label="Order"
                  className="xl:col-span-3"
                />
                <TextField<CreateVocabularyValues>
                  name={`items.${index}.titleEn` as never}
                  label="Word EN"
                  className="xl:col-span-4"
                />
                <TextField<CreateVocabularyValues>
                  name={`items.${index}.partsOfSpeech` as never}
                  label="Part of Speech"
                  className="xl:col-span-4"
                />
                <AudioUrlField<CreateVocabularyValues>
                  name={`items.${index}.audioUrl` as never}
                  label="Audio"
                  accessToken={accessToken}
                  tts={{
                    textPath: `items.${index}.titleZh` as never,
                    purpose: "vocabulary-audio",
                  }}
                  className="xl:col-span-4"
                />
              </div>

              <LivePinyinSync<CreateVocabularyValues>
                sourceName={`items.${index}.titleZh` as never}
                targetName={`items.${index}.pinyin` as never}
              />
            </div>
          ))}

          {showAddItemButton ? (
            <button
              type="button"
              className="admin-button gap-2"
              onClick={() => {
                vocabularyArray.append({
                  ...emptyVocabularyItem,
                  reading: defaultReadingId,
                  order: vocabularyArray.fields.length + 1,
                });
              }}
              disabled={structureLocked}
            >
              <Plus size={14} /> {addItemButtonLabel}
            </button>
          ) : null}
        </div>
      )}
    </FieldArray>
  );
}
