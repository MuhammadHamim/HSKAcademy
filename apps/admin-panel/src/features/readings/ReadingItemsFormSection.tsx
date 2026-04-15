import { FieldArray, TextField, TextareaField } from "@repo/forms";
import { Plus, Trash2 } from "lucide-react";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { LivePinyinSync } from "@/features/content/shared/LivePinyinSync";
import {
  emptyReadingItem,
  type CreateReadingsValues,
} from "@/features/readings/schemas";

type ReadingItemsFormSectionProps = {
  accessToken: string;
  disableMutations: boolean;
  lockStructure?: boolean;
  showAddItemButton?: boolean;
  addItemButtonLabel?: string;
};

export function ReadingItemsFormSection({
  accessToken,
  disableMutations,
  lockStructure = false,
  showAddItemButton = true,
  addItemButtonLabel = "Add Reading Item",
}: ReadingItemsFormSectionProps) {
  const structureLocked = disableMutations || lockStructure;

  return (
    <FieldArray<CreateReadingsValues> name={"items" as const}>
      {(readingArray) => (
        <div className="space-y-4">
          {readingArray.fields.map((field, readingIndex) => (
            <div
              key={field.id}
              className="admin-reveal rounded-md border border-border/60 bg-linear-to-br from-white via-cyan-50/30 to-sky-50/40 p-4 dark:border-sky-500/35 dark:from-slate-950 dark:via-slate-900 dark:to-sky-950/35"
              style={{ animationDelay: `${readingIndex * 55}ms` }}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-sky-800 dark:text-sky-200">
                  Reading #{readingIndex + 1}
                </h4>
                <button
                  type="button"
                  className="admin-button h-8 w-full px-2 sm:w-auto"
                  onClick={() => readingArray.remove(readingIndex)}
                  disabled={structureLocked || readingArray.fields.length === 1}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="admin-form-grid">
                <TextField<CreateReadingsValues>
                  name={`items.${readingIndex}.titleEn` as never}
                  label="Title EN"
                  className="xl:col-span-4"
                />
                <TextField<CreateReadingsValues>
                  name={`items.${readingIndex}.titleZh` as never}
                  label="Title ZH"
                  className="xl:col-span-4"
                />
                <TextField<CreateReadingsValues>
                  name={`items.${readingIndex}.titlePinyin` as never}
                  label="Title Pinyin"
                  className="xl:col-span-4"
                />
                <AudioUrlField<CreateReadingsValues>
                  name={`items.${readingIndex}.listeningUrl` as never}
                  label="Listening Audio"
                  accessToken={accessToken}
                  className="xl:col-span-8"
                />
                <TextField<CreateReadingsValues>
                  name={`items.${readingIndex}.order` as never}
                  label="Order"
                  type="number"
                  className="xl:col-span-4"
                />
              </div>

              <LivePinyinSync<CreateReadingsValues>
                sourceName={`items.${readingIndex}.titleZh` as never}
                targetName={`items.${readingIndex}.titlePinyin` as never}
              />

              <div className="mt-4 space-y-3 rounded-md border border-border/40 bg-muted/20 p-3 dark:border-border/65 dark:bg-slate-900/45">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Content Blocks
                  </h5>
                </div>

                <FieldArray<CreateReadingsValues>
                  name={`items.${readingIndex}.content` as never}
                >
                  {(contentArray) => (
                    <div className="space-y-3">
                      {contentArray.fields.map((contentField, contentIndex) => (
                        <div
                          key={contentField.id}
                          className="admin-reveal rounded-md border border-border/40 bg-card p-3"
                          style={{
                            animationDelay: `${readingIndex * 55 + contentIndex * 35}ms`,
                          }}
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Block #{contentIndex + 1}
                            </span>
                            <button
                              type="button"
                              className="admin-button h-7 px-2"
                              onClick={() => contentArray.remove(contentIndex)}
                              disabled={
                                structureLocked ||
                                contentArray.fields.length === 1
                              }
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                            <TextField<CreateReadingsValues>
                              name={
                                `items.${readingIndex}.content.${contentIndex}.narrator` as never
                              }
                              label="Narrator"
                            />
                            <TextField<CreateReadingsValues>
                              name={
                                `items.${readingIndex}.content.${contentIndex}.order` as never
                              }
                              type="number"
                              label="Order"
                            />
                            <AudioUrlField<CreateReadingsValues>
                              name={
                                `items.${readingIndex}.content.${contentIndex}.textAudio` as never
                              }
                              label="Block Audio"
                              accessToken={accessToken}
                              tts={{
                                textPath:
                                  `items.${readingIndex}.content.${contentIndex}.textZh` as never,
                                purpose: "reading-line-audio",
                              }}
                              className="md:col-span-2"
                            />
                            <TextareaField<CreateReadingsValues>
                              name={
                                `items.${readingIndex}.content.${contentIndex}.textZh` as never
                              }
                              label="Text ZH"
                              rows={2}
                              className="md:col-span-2"
                            />
                            <TextField<CreateReadingsValues>
                              name={
                                `items.${readingIndex}.content.${contentIndex}.textPinyin` as never
                              }
                              label="Text Pinyin"
                              className="md:col-span-2"
                            />
                            <TextareaField<CreateReadingsValues>
                              name={
                                `items.${readingIndex}.content.${contentIndex}.textEn` as never
                              }
                              label="Text EN"
                              rows={2}
                              className="md:col-span-2"
                            />
                          </div>

                          <LivePinyinSync<CreateReadingsValues>
                            sourceName={
                              `items.${readingIndex}.content.${contentIndex}.textZh` as never
                            }
                            targetName={
                              `items.${readingIndex}.content.${contentIndex}.textPinyin` as never
                            }
                          />
                        </div>
                      ))}

                      <button
                        type="button"
                        className="admin-button w-full gap-2"
                        disabled={structureLocked}
                        onClick={() => {
                          contentArray.append({
                            narrator: "",
                            textZh: "",
                            textPinyin: "",
                            textEn: "",
                            textAudio: "",
                            order: contentArray.fields.length + 1,
                          });
                        }}
                      >
                        <Plus size={14} /> Add Content Block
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
                readingArray.append({
                  ...emptyReadingItem,
                  order: readingArray.fields.length + 1,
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
