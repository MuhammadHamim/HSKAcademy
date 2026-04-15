import { FieldArray, SelectField, TextField, TextareaField } from "@repo/forms";
import { Plus, Trash2 } from "lucide-react";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { LivePinyinSync } from "@/features/content/shared/LivePinyinSync";
import { RichTextEditorField } from "@/features/content/shared/RichTextEditorField";
import {
  emptyGrammarItem,
  type CreateGrammarValues,
} from "@/features/grammar/schemas";

type SelectOption = { value: string; label?: string; text?: string };

type GrammarItemsFormSectionProps = {
  accessToken: string;
  disableMutations: boolean;
  lockStructure?: boolean;
  showAddItemButton?: boolean;
  addItemButtonLabel?: string;
  readingFieldMode?: "select" | "text";
  readingOptions?: SelectOption[];
  readingOptionsByLessonOrder?: Record<number, SelectOption[]>;
  lessonOrder?: number;
  readingPlaceholder?: string;
  readingDisabled?: boolean;
};

export function GrammarItemsFormSection({
  accessToken,
  disableMutations,
  lockStructure = false,
  showAddItemButton = true,
  addItemButtonLabel = "Add Grammar Point",
  readingFieldMode = "select",
  readingOptions = [],
  readingOptionsByLessonOrder,
  lessonOrder,
  readingPlaceholder = "Not linked to a reading",
  readingDisabled = false,
}: GrammarItemsFormSectionProps) {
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
    <FieldArray<CreateGrammarValues> name={"items" as const}>
      {(grammarArray) => (
        <div className="space-y-4">
          {grammarArray.fields.map((field, grammarIndex) => (
            <div
              key={field.id}
              className="admin-reveal rounded-md border border-border/60 bg-linear-to-br from-white via-cyan-50/30 to-sky-50/40 p-4 dark:border-sky-500/35 dark:from-slate-950 dark:via-slate-900 dark:to-sky-950/35"
              style={{ animationDelay: `${grammarIndex * 55}ms` }}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-sky-800 dark:text-sky-200">
                  Grammar #{grammarIndex + 1}
                </h4>
                <button
                  type="button"
                  className="admin-button h-8 w-full px-2 sm:w-auto"
                  onClick={() => grammarArray.remove(grammarIndex)}
                  disabled={structureLocked || grammarArray.fields.length === 1}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="admin-form-grid">
                {readingFieldMode === "select" ? (
                  <SelectField<CreateGrammarValues>
                    name={`items.${grammarIndex}.reading` as never}
                    label="Reading (Optional)"
                    options={scopedReadingOptions}
                    placeholder={resolvedReadingPlaceholder}
                    disabled={
                      readingDisabled || scopedReadingOptions.length === 0
                    }
                    className="xl:col-span-6"
                  />
                ) : (
                  <TextField<CreateGrammarValues>
                    name={`items.${grammarIndex}.reading` as never}
                    label="Reading Id (Optional)"
                    className="xl:col-span-6"
                  />
                )}
                <TextField<CreateGrammarValues>
                  name={`items.${grammarIndex}.order` as never}
                  type="number"
                  label="Order"
                  className="xl:col-span-2"
                />
                <TextField<CreateGrammarValues>
                  name={`items.${grammarIndex}.title` as never}
                  label="Grammar Title"
                  className="xl:col-span-4"
                />

                <div className="xl:col-span-12 rounded-md border border-teal-300/70 bg-linear-to-r from-teal-50 via-emerald-50 to-cyan-50 p-3 dark:border-cyan-500/45 dark:from-[#062930] dark:via-[#064049] dark:to-[#07575f]">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-teal-700 dark:text-cyan-200">
                    Grammar Structure
                  </p>
                  <TextField<CreateGrammarValues>
                    name={`items.${grammarIndex}.structure` as never}
                    label="Structure"
                    className="xl:col-span-12"
                  />
                </div>

                <RichTextEditorField<CreateGrammarValues>
                  name={`items.${grammarIndex}.explanation` as never}
                  label="Explanation (Rich Text)"
                  placeholder="Explain usage, edge cases, and notes..."
                  className="admin-explanation-tone xl:col-span-12"
                />
              </div>

              <div className="mt-4 space-y-3 rounded-md border border-border/40 bg-muted/20 p-3 dark:border-border/65 dark:bg-slate-900/45">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Examples
                  </h5>
                </div>

                <FieldArray<CreateGrammarValues>
                  name={`items.${grammarIndex}.examples` as never}
                >
                  {(exampleArray) => (
                    <div className="space-y-3">
                      {exampleArray.fields.map((exampleField, exampleIndex) => (
                        <div
                          key={exampleField.id}
                          className="admin-reveal rounded-md border border-border/40 bg-card p-3"
                          style={{
                            animationDelay: `${grammarIndex * 55 + exampleIndex * 35}ms`,
                          }}
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Example #{exampleIndex + 1}
                            </span>
                            <button
                              type="button"
                              className="admin-button h-7 px-2"
                              onClick={() => exampleArray.remove(exampleIndex)}
                              disabled={
                                structureLocked ||
                                exampleArray.fields.length === 1
                              }
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                            <TextField<CreateGrammarValues>
                              name={
                                `items.${grammarIndex}.examples.${exampleIndex}.order` as never
                              }
                              label="Order"
                              type="number"
                            />
                            <AudioUrlField<CreateGrammarValues>
                              name={
                                `items.${grammarIndex}.examples.${exampleIndex}.textAudio` as never
                              }
                              label="Audio"
                              accessToken={accessToken}
                              tts={{
                                textPath:
                                  `items.${grammarIndex}.examples.${exampleIndex}.textZh` as never,
                                purpose: "grammar-example-audio",
                              }}
                              className="md:col-span-2"
                            />
                            <TextareaField<CreateGrammarValues>
                              name={
                                `items.${grammarIndex}.examples.${exampleIndex}.textZh` as never
                              }
                              label="Example ZH"
                              rows={2}
                              className="md:col-span-2"
                            />
                            <TextField<CreateGrammarValues>
                              name={
                                `items.${grammarIndex}.examples.${exampleIndex}.textPinyin` as never
                              }
                              label="Example Pinyin"
                              className="md:col-span-2"
                            />
                            <TextareaField<CreateGrammarValues>
                              name={
                                `items.${grammarIndex}.examples.${exampleIndex}.textEn` as never
                              }
                              label="Example EN"
                              rows={2}
                              className="md:col-span-2"
                            />
                          </div>

                          <LivePinyinSync<CreateGrammarValues>
                            sourceName={
                              `items.${grammarIndex}.examples.${exampleIndex}.textZh` as never
                            }
                            targetName={
                              `items.${grammarIndex}.examples.${exampleIndex}.textPinyin` as never
                            }
                          />
                        </div>
                      ))}

                      <button
                        type="button"
                        className="admin-button w-full gap-2"
                        disabled={structureLocked}
                        onClick={() => {
                          exampleArray.append({
                            textZh: "",
                            textPinyin: "",
                            textEn: "",
                            textAudio: "",
                            order: exampleArray.fields.length + 1,
                          });
                        }}
                      >
                        <Plus size={14} /> Add Example
                      </button>
                    </div>
                  )}
                </FieldArray>
              </div>
            </div>
          ))}

          {showAddItemButton ? (
            <button
              type="button"
              className="admin-button gap-2"
              onClick={() => {
                grammarArray.append({
                  ...emptyGrammarItem,
                  order: grammarArray.fields.length + 1,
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
