import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckboxField,
  FieldArray,
  FileField,
  GenericForm,
  SelectField,
  TextField,
  TextareaField,
} from "@repo/forms";
import {
  createAdminContent,
  deleteAdminContent,
  fetchCourses,
  hskQueryKeys,
  importLessonContent,
  updateAdminContent,
  useAdminListQuery,
} from "@repo/queries";
import type { ICourse, IGrammar, ILesson, IReading } from "@repo/types";
import { Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { LivePinyinSync } from "@/features/content/shared/LivePinyinSync";
import {
  ManageFilterPanel,
  ParentScopeBadges,
} from "@/features/content/shared/ManageViewDecor";
import { RichTextEditorField } from "@/features/content/shared/RichTextEditorField";
import { ScopeSelectorCard } from "@/features/content/shared/ScopeSelectorCard";
import {
  copyText,
  createBaseImportPayload,
  extractImportItems,
  findCourseById,
  findLessonById,
  getStatusBannerClass,
  grammarImportExample,
  parseJsonObject,
  readImportJsonText,
  resolveLinkedId,
  stringifyPrettyJson,
  toCourseOptions,
  toErrorMessage,
  toLessonOptions,
  toReadingOptions,
} from "@/features/content/shared/helpers";
import {
  createGrammarSchema,
  emptyGrammarItem,
  importGrammarSchema,
  type CreateGrammarValues,
  type ImportGrammarValues,
} from "@/features/grammar/schemas";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";

type GrammarManagerProps = {
  accessToken: string;
};

export function GrammarManager({ accessToken }: GrammarManagerProps) {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const scopeLessonId = useCurriculumScopeStore((state) => state.lessonId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const setScopeLessonId = useCurriculumScopeStore((state) => state.setLesson);
  const applyScope = useCurriculumScopeStore((state) => state.applyScope);
  const [manualFormSeed, setManualFormSeed] = useState(0);
  const [importFormSeed, setImportFormSeed] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [importResult, setImportResult] = useState("");
  const [manageSearch, setManageSearch] = useState("");
  const [activeView, setActiveView] = useState<"form" | "manage">("form");
  const [editingGrammar, setEditingGrammar] = useState<IGrammar | null>(null);

  const coursesQuery = useQuery({
    queryKey: hskQueryKeys.courses,
    queryFn: () => fetchCourses({ sort: "order" }),
  });

  const lessonsQuery = useAdminListQuery<ILesson[]>("lessons", accessToken, {
    course: scopeCourseId || undefined,
    sort: "order",
    limit: 300,
  });

  const readingsQuery = useAdminListQuery<IReading[]>("readings", accessToken, {
    lesson: scopeLessonId || undefined,
    sort: "order",
    limit: 500,
  });

  const grammarQuery = useAdminListQuery<IGrammar[]>("grammar", accessToken, {
    course: scopeCourseId || undefined,
    lesson: scopeLessonId || undefined,
    sort: "order",
    limit: 500,
  });

  const courses = (coursesQuery.data ?? []) as ICourse[];
  const lessons = lessonsQuery.data ?? [];
  const readings = readingsQuery.data ?? [];
  const grammarItems = grammarQuery.data ?? [];

  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);
  const lessonOptions = useMemo(() => toLessonOptions(lessons), [lessons]);
  const readingOptions = useMemo(() => toReadingOptions(readings), [readings]);

  const selectedCourse = findCourseById(courses, scopeCourseId);
  const selectedLesson = findLessonById(lessons, scopeLessonId);
  const courseLookup = useMemo(
    () => new Map(courses.map((course) => [course._id, course])),
    [courses],
  );
  const lessonLookup = useMemo(
    () => new Map(lessons.map((lesson) => [lesson._id, lesson])),
    [lessons],
  );
  const readingLookup = useMemo(
    () => new Map(readings.map((reading) => [reading._id, reading])),
    [readings],
  );

  const activeCourseLabel = selectedCourse
    ? selectedCourse.titleEn
    : "All courses";
  const activeLessonLabel = selectedLesson
    ? `L${selectedLesson.order} ${selectedLesson.titleEn}`
    : "All lessons";

  const getCourseLabel = (courseValue: unknown) => {
    const courseId = resolveLinkedId(courseValue);
    if (!courseId) return activeCourseLabel;
    return courseLookup.get(courseId)?.titleEn ?? courseId;
  };

  const getLessonLabel = (lessonValue: unknown) => {
    const lessonId = resolveLinkedId(lessonValue);
    if (!lessonId) return activeLessonLabel;

    const lesson = lessonLookup.get(lessonId);
    if (!lesson) return lessonId;
    return `L${lesson.order} ${lesson.titleEn}`;
  };

  const getReadingLabel = (readingValue: unknown) => {
    const readingId = resolveLinkedId(readingValue);
    if (!readingId) return "Not linked";

    const reading = readingLookup.get(readingId);
    if (!reading) return readingId;
    return `#${reading.order} ${reading.titleEn}`;
  };

  const filteredGrammar = useMemo(() => {
    const keyword = manageSearch.trim().toLowerCase();
    if (!keyword) {
      return grammarItems;
    }

    return grammarItems.filter((item) => {
      const haystack = [
        item.title,
        item.structure,
        String(item.order),
        item.explanation,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(keyword);
    });
  }, [grammarItems, manageSearch]);

  const canSubmitGrammar = Boolean(selectedCourse && selectedLesson);
  const requestedMode = searchParams.get("mode");
  const requestedEditId = searchParams.get("edit");
  const handledDeepLinkKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (requestedMode === "manage" || requestedMode === "form") {
      setActiveView(requestedMode);
    }
  }, [requestedMode]);

  useEffect(() => {
    if (!requestedEditId || !scopeLessonId || grammarQuery.isLoading) {
      return;
    }

    const deepLinkKey = `${requestedEditId}:${scopeLessonId}`;
    if (handledDeepLinkKeyRef.current === deepLinkKey) {
      return;
    }

    const targetGrammar = grammarItems.find(
      (item) => item._id === requestedEditId,
    );
    handledDeepLinkKeyRef.current = deepLinkKey;

    if (!targetGrammar) {
      setStatusMessage(
        "Requested grammar item was not found in the selected lesson.",
      );
      return;
    }

    setEditingGrammar(targetGrammar);
    setActiveView("form");
  }, [grammarItems, grammarQuery.isLoading, requestedEditId, scopeLessonId]);

  return (
    <PageScaffold
      title="Grammar Studio"
      description="Create grammar points with rich-text explanations, linked readings, ordered examples, and JSON import support."
      actions={
        <span className="admin-pill">
          {grammarItems.length} grammar points loaded
        </span>
      }
    >
      <ScopeSelectorCard
        title="Scope Selection"
        description="Select course and lesson first, then create grammar points for that lesson."
        courseOptions={courseOptions}
        lessonOptions={lessonOptions}
        initialCourseId={scopeCourseId}
        initialLessonId={scopeLessonId}
        onCourseChange={(courseId) => {
          setScopeCourseId(courseId);
        }}
        onLessonChange={(lessonId) => {
          setScopeLessonId(lessonId);
        }}
        onApply={(scope) => {
          applyScope({
            courseId: scope.course,
            lessonId: scope.lesson,
          });
          setManageSearch("");
          setStatusMessage("");
          setImportResult("");
          setEditingGrammar(null);
          setActiveView("form");
        }}
      />

      <AdminCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">
            Grammar Workflow
          </h3>
          <span className="admin-pill">Submenu View</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`admin-button ${activeView === "form" ? "admin-button-primary" : ""}`}
            onClick={() => setActiveView("form")}
          >
            {editingGrammar ? "Update Form" : "Create Form"}
          </button>
          <button
            type="button"
            className={`admin-button ${activeView === "manage" ? "admin-button-primary" : ""}`}
            onClick={() => setActiveView("manage")}
          >
            Manage Content
          </button>
        </div>
      </AdminCard>

      {activeView === "form" ? (
        <AdminCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-foreground">
                {editingGrammar ? "Update Grammar" : "Create Grammar Points"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {editingGrammar
                  ? "Editing selected grammar item using the same reusable form."
                  : "Use plus buttons to add grammar points and nested example rows."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="admin-pill">
                Audio upload is per-example field
              </span>
              {editingGrammar ? (
                <button
                  type="button"
                  className="admin-button"
                  onClick={() => setEditingGrammar(null)}
                >
                  Cancel Update
                </button>
              ) : null}
            </div>
          </div>

          {!canSubmitGrammar ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Select course and lesson from the scope card first.
            </p>
          ) : null}

          <GenericForm<CreateGrammarValues>
            key={`grammar-form-${manualFormSeed}-${scopeLessonId}-${editingGrammar?._id ?? "create"}`}
            schema={createGrammarSchema}
            initialValues={{
              items: [
                editingGrammar
                  ? {
                      reading: editingGrammar.reading ?? "",
                      title: editingGrammar.title,
                      order: editingGrammar.order,
                      explanation: editingGrammar.explanation,
                      structure: editingGrammar.structure,
                      examples: editingGrammar.examples?.map(
                        (example, index) => ({
                          textZh: example.textZh,
                          textEn: example.textEn,
                          textPinyin: example.textPinyin,
                          textAudio: example.textAudio ?? "",
                          order: example.order ?? index + 1,
                        }),
                      ) ?? [emptyGrammarItem.examples[0]],
                    }
                  : emptyGrammarItem,
              ],
            }}
            onSubmit={async (values) => {
              try {
                if (!selectedCourse || !selectedLesson) {
                  throw new Error("Please select course and lesson first");
                }

                if (editingGrammar) {
                  const item = values.items[0];
                  if (!item) {
                    throw new Error("Grammar form row is missing");
                  }

                  await updateAdminContent(
                    "grammar",
                    editingGrammar._id,
                    {
                      reading: item.reading || undefined,
                      title: item.title,
                      order: item.order,
                      explanation: item.explanation,
                      structure: item.structure,
                      examples: item.examples.map((example) => ({
                        textZh: example.textZh,
                        textEn: example.textEn,
                        textPinyin: example.textPinyin,
                        textAudio: example.textAudio.trim() || undefined,
                        order: example.order,
                      })),
                    },
                    accessToken,
                  );

                  setStatusMessage("Grammar item updated successfully.");
                  setEditingGrammar(null);
                } else {
                  for (const item of values.items) {
                    await createAdminContent(
                      "grammar",
                      {
                        course: selectedCourse._id,
                        lesson: selectedLesson._id,
                        reading: item.reading || undefined,
                        title: item.title,
                        order: item.order,
                        explanation: item.explanation,
                        structure: item.structure,
                        examples: item.examples.map((example) => ({
                          textZh: example.textZh,
                          textEn: example.textEn,
                          textPinyin: example.textPinyin,
                          textAudio: example.textAudio.trim() || undefined,
                          order: example.order,
                        })),
                      },
                      accessToken,
                    );
                  }

                  setStatusMessage(
                    `${values.items.length} grammar point(s) created successfully.`,
                  );
                  setManualFormSeed((seed) => seed + 1);
                }

                await queryClient.invalidateQueries({
                  queryKey: ["admin", "grammar"],
                });
              } catch (error) {
                setStatusMessage(toErrorMessage(error));
              }
            }}
          >
            <FieldArray<CreateGrammarValues> name={"items" as const}>
              {(grammarArray) => (
                <div className="space-y-4">
                  {grammarArray.fields.map((field, grammarIndex) => (
                    <div
                      key={field.id}
                      className="rounded-md border border-border/50 bg-card/60 p-4"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-foreground">
                          Grammar #{grammarIndex + 1}
                        </h4>
                        <button
                          type="button"
                          className="admin-button h-8 px-2"
                          onClick={() => grammarArray.remove(grammarIndex)}
                          disabled={
                            editingGrammar !== null ||
                            grammarArray.fields.length === 1
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="admin-form-grid">
                        <SelectField<CreateGrammarValues>
                          name={`items.${grammarIndex}.reading` as never}
                          label="Reading (Optional)"
                          options={readingOptions}
                          placeholder="Not linked to a reading"
                          className="xl:col-span-6"
                        />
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
                        <TextField<CreateGrammarValues>
                          name={`items.${grammarIndex}.structure` as never}
                          label="Structure"
                          className="xl:col-span-12"
                        />
                        <RichTextEditorField<CreateGrammarValues>
                          name={`items.${grammarIndex}.explanation` as never}
                          label="Explanation (Rich Text)"
                          placeholder="Explain usage, edge cases, and notes..."
                          className="xl:col-span-12"
                        />
                      </div>

                      <div className="mt-4 space-y-3 rounded-md border border-border/40 bg-muted/20 p-3">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Examples
                          </h5>
                        </div>

                        <FieldArray<CreateGrammarValues>
                          name={`items.${grammarIndex}.examples` as never}
                        >
                          {(exampleArray) => (
                            <div className="space-y-3">
                              {exampleArray.fields.map(
                                (exampleField, exampleIndex) => (
                                  <div
                                    key={exampleField.id}
                                    className="rounded-md border border-border/40 bg-card p-3"
                                  >
                                    <div className="mb-2 flex items-center justify-between">
                                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                        Example #{exampleIndex + 1}
                                      </span>
                                      <button
                                        type="button"
                                        className="admin-button h-7 px-2"
                                        onClick={() =>
                                          exampleArray.remove(exampleIndex)
                                        }
                                        disabled={
                                          editingGrammar !== null ||
                                          exampleArray.fields.length === 1
                                        }
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>

                                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                                      <LivePinyinSync<CreateGrammarValues>
                                        sourceName={
                                          `items.${grammarIndex}.examples.${exampleIndex}.textZh` as never
                                        }
                                        targetName={
                                          `items.${grammarIndex}.examples.${exampleIndex}.textPinyin` as never
                                        }
                                      />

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
                                      <TextareaField<CreateGrammarValues>
                                        name={
                                          `items.${grammarIndex}.examples.${exampleIndex}.textEn` as never
                                        }
                                        label="Example EN"
                                        rows={2}
                                        className="md:col-span-2"
                                      />
                                      <TextareaField<CreateGrammarValues>
                                        name={
                                          `items.${grammarIndex}.examples.${exampleIndex}.textPinyin` as never
                                        }
                                        label="Example Pinyin"
                                        rows={2}
                                        className="md:col-span-2"
                                      />
                                    </div>
                                  </div>
                                ),
                              )}

                              <button
                                type="button"
                                className="admin-button w-full gap-2"
                                disabled={editingGrammar !== null}
                                onClick={() => {
                                  exampleArray.append({
                                    textZh: "",
                                    textEn: "",
                                    textPinyin: "",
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

                  <div className="flex flex-wrap gap-2">
                    {editingGrammar ? null : (
                      <button
                        type="button"
                        className="admin-button gap-2"
                        onClick={() => {
                          grammarArray.append({
                            ...emptyGrammarItem,
                            order: grammarArray.fields.length + 1,
                          });
                        }}
                      >
                        <Plus size={14} /> Add Grammar Point
                      </button>
                    )}
                    <button
                      type="submit"
                      className="admin-button admin-button-primary"
                      disabled={!canSubmitGrammar}
                    >
                      {editingGrammar ? "Update Grammar" : "Create Grammar"}
                    </button>
                  </div>
                </div>
              )}
            </FieldArray>
          </GenericForm>

          {statusMessage ? (
            <p className={getStatusBannerClass(statusMessage)}>
              {statusMessage}
            </p>
          ) : null}
        </AdminCard>
      ) : null}

      {activeView === "manage" ? (
        <AdminCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-foreground">
              Manage Existing Grammar
            </h3>
            <span className="admin-pill">Edit / Delete</span>
          </div>

          <ManageFilterPanel
            courseLabel={activeCourseLabel}
            lessonLabel={activeLessonLabel}
            searchValue={manageSearch}
            onSearchChange={setManageSearch}
            resultCount={filteredGrammar.length}
            totalCount={grammarItems.length}
            placeholder="Search grammar title, structure, explanation..."
          />

          {grammarItems.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No grammar items found for selected scope.
            </p>
          ) : filteredGrammar.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No grammar items match the current search.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredGrammar.map((item) => (
                <div
                  key={item._id}
                  className="admin-subtle-card border border-border/40 bg-white/60 p-4 shadow-sm backdrop-blur-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        #{item.order} {item.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.structure}
                      </p>
                      <ParentScopeBadges
                        items={[
                          {
                            label: "Course",
                            value: getCourseLabel(item.course),
                            tone: "accent",
                          },
                          {
                            label: "Lesson",
                            value: getLessonLabel(item.lesson),
                            tone: "default",
                          },
                          {
                            label: "Reading",
                            value: getReadingLabel(item.reading),
                            tone: "default",
                          },
                        ]}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="admin-button"
                        onClick={() => {
                          setEditingGrammar(item);
                          setActiveView("form");
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="admin-button border-destructive/30 text-destructive hover:bg-destructive/10"
                        onClick={async () => {
                          try {
                            await deleteAdminContent(
                              "grammar",
                              item._id,
                              accessToken,
                            );

                            await queryClient.invalidateQueries({
                              queryKey: ["admin", "grammar"],
                            });

                            if (editingGrammar?._id === item._id) {
                              setEditingGrammar(null);
                            }

                            setStatusMessage(
                              "Grammar item deleted successfully.",
                            );
                          } catch (error) {
                            setStatusMessage(toErrorMessage(error));
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : null}

      {activeView === "form" ? (
        <AdminCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-foreground">
                Import Grammar from JSON
              </h3>
              <p className="text-sm text-muted-foreground">
                Paste JSON or upload file. Explanation supports HTML from
                rich-text editor output.
              </p>
            </div>
            <button
              type="button"
              className="admin-button"
              onClick={async () => {
                await copyText(stringifyPrettyJson(grammarImportExample));
              }}
            >
              Copy Example JSON
            </button>
          </div>

          <pre className="max-h-72 overflow-auto rounded-md border border-border/60 bg-background p-3 text-xs text-muted-foreground">
            {stringifyPrettyJson(grammarImportExample)}
          </pre>

          <GenericForm<ImportGrammarValues>
            key={`import-grammar-${importFormSeed}-${scopeLessonId}`}
            schema={importGrammarSchema}
            initialValues={{
              dryRun: false,
              payloadText: stringifyPrettyJson(grammarImportExample),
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
                  "grammar",
                  selectedCourse,
                  selectedLesson,
                  items,
                  values.dryRun,
                );

                const response = await importLessonContent(
                  "grammar",
                  payload,
                  accessToken,
                );

                setImportResult(stringifyPrettyJson(response));
                setImportFormSeed((seed) => seed + 1);
                await queryClient.invalidateQueries({
                  queryKey: ["admin", "grammar"],
                });
              } catch (error) {
                setImportResult(toErrorMessage(error));
              }
            }}
          >
            <div className="space-y-3">
              <CheckboxField<ImportGrammarValues>
                name="dryRun"
                label="Dry Run"
              />
              <FileField<ImportGrammarValues>
                name="payloadFile"
                label="Upload JSON File"
                accept="application/json,.json"
              />
              <TextareaField<ImportGrammarValues>
                name="payloadText"
                label="Or Paste JSON"
                rows={14}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="admin-button admin-button-primary"
                >
                  Import Grammar
                </button>
              </div>
            </div>
          </GenericForm>

          {importResult ? (
            <pre className="max-h-56 overflow-auto rounded-md border border-border/60 bg-background p-3 text-xs text-muted-foreground">
              {importResult}
            </pre>
          ) : null}
        </AdminCard>
      ) : null}
    </PageScaffold>
  );
}
