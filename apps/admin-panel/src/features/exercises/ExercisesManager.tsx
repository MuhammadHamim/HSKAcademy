import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import { FieldArray, GenericForm } from "@repo/forms";
import type {
  ExerciseSection,
  ExerciseType,
  IAdminExercise,
  ILesson,
} from "@repo/types";
import { Plus } from "lucide-react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import {
  useAdminCoursesFirestoreQuery,
  useAdminExercisesFirestoreQuery,
  useAdminLessonsFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import { ConfirmActionDialog } from "@/features/content/shared/ConfirmActionDialog";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import { DestructiveActionButton } from "@/features/content/shared/DestructiveActionButton";
import {
  ManageFilterPanel,
  ParentScopeBadges,
} from "@/features/content/shared/ManageViewDecor";
import { ScopeSelectorCard } from "@/features/content/shared/ScopeSelectorCard";
import {
  findCourseById,
  findLessonById,
  getExercisePayloadTemplate,
  parseJsonObject,
  resolveContentScopeIds,
  resolveLinkedId,
  sanitizeAdminContentPayload,
  stringifyPrettyJson,
  toCourseOptions,
  toErrorMessage,
  toLessonOptions,
} from "@/features/content/shared/helpers";
import { ExerciseRowCard } from "@/features/exercises/components/ExerciseRowCard";
import {
  formatPayloadValidationErrors,
  validateExercisePayload,
} from "@/features/exercises/payloadValidation";
import { ExerciseLessonAutoFillPanel } from "@/features/exercises/components/ExerciseLessonAutoFillPanel";
import {
  createExercisesSchema,
  emptyExerciseItem,
  EXERCISE_REQUIRED_PAYLOAD_KEYS,
  normalizeExerciseSection,
  type CreateExercisesValues,
} from "@/features/exercises/schemas";
import {
  createAdminExerciseData,
  deleteAdminExerciseData,
  fetchAdminExerciseData,
  updateAdminExerciseData,
} from "@/features/exercises/services/admin-exercise-data.service";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import { runCrudActionToast, toastStatusUpdate } from "@/lib/toast-feedback";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";

type ExercisesManagerProps = {
  accessToken: string;
};

const HSK3_EXERCISE_ROW_SEQUENCE: ReadonlyArray<{
  type: ExerciseType;
  section: ExerciseSection;
}> = [
  { type: "listen-choose-picture", section: "Listening" },
  { type: "listen-decide-true-false-sentence", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "match-sentences", section: "Reading" },
  { type: "fill-the-blanks", section: "Reading" },
  { type: "choose-right-answers", section: "Reading" },
  { type: "rearrange-words", section: "Writing" },
];

const HSK4_EXERCISE_ROW_SEQUENCE: ReadonlyArray<{
  type: ExerciseType;
  section: ExerciseSection;
}> = [
  { type: "listen-decide-true-false-sentence", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "listen-choose-options", section: "Listening" },
  { type: "fill-the-blanks", section: "Reading" },
  { type: "fill-the-blanks", section: "Reading" },
  { type: "rearrange-sentences", section: "Reading" },
  { type: "choose-right-answers", section: "Reading" },
  { type: "rearrange-words", section: "Writing" },
  { type: "picture-to-sentence", section: "Writing" },
];

export function ExercisesManager({ accessToken }: ExercisesManagerProps) {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const scopeLessonId = useCurriculumScopeStore((state) => state.lessonId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const setScopeLessonId = useCurriculumScopeStore((state) => state.setLesson);
  const applyScope = useCurriculumScopeStore((state) => state.applyScope);
  const [manualFormSeed, setManualFormSeed] = useState(0);
  const [, setStatusMessage] = useState("");
  const [manageSearch, setManageSearch] = useState("");
  const [activeView, setActiveView] = useState<"form" | "manage">("form");
  const [editingExercise, setEditingExercise] = useState<IAdminExercise | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDeleteExercise, setPendingDeleteExercise] =
    useState<IAdminExercise | null>(null);
  const [isDeletingExercise, setIsDeletingExercise] = useState(false);

  const coursesQuery = useAdminCoursesFirestoreQuery({
    staleTime: ADMIN_COURSES_STALE_TIME_MS,
  });

  const lessonsQuery = useAdminLessonsFirestoreQuery(
    {
      course: scopeCourseId || undefined,
      sort: "order",
      limit: 300,
    },
    {
      enabled: Boolean(scopeCourseId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const exercisesQuery = useAdminExercisesFirestoreQuery(
    {
      course: scopeCourseId || undefined,
      lesson: scopeLessonId || undefined,
      sort: "order",
      limit: 500,
    },
    {
      enabled: Boolean(scopeCourseId && scopeLessonId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const courses = coursesQuery.data ?? [];
  const lessons = scopeCourseId ? (lessonsQuery.data ?? []) : [];
  const exercises = exercisesQuery.data ?? [];
  const exercisesLookup = useMemo(
    () => new Map(exercises.map((item) => [item._id, item])),
    [exercises],
  );
  const nextLessonExerciseOrder = useMemo(() => {
    const maxOrder = exercises.reduce((max, exercise) => {
      const current = Number(exercise.order);
      if (!Number.isFinite(current)) {
        return max;
      }
      return Math.max(max, current);
    }, 0);

    return maxOrder + 1;
  }, [exercises]);

  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);
  const lessonOptions = useMemo(() => toLessonOptions(lessons), [lessons]);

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

  const activeCourseLabel = selectedCourse
    ? selectedCourse.titleEn
    : "All courses";
  const activeLessonLabel = selectedLesson
    ? `L${selectedLesson.order} ${selectedLesson.titleEn}`
    : "All lessons";
  const manageFilterSelectClass =
    "h-10 w-full rounded-md border border-border/60 bg-background/85 px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10";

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

  const filteredExercises = useMemo(() => {
    const keyword = manageSearch.trim().toLowerCase();
    if (!keyword) {
      return exercises;
    }

    return exercises.filter((item) => {
      const haystack = [
        item.title.en,
        item.title.zh,
        item.type,
        item.section,
        String(item.order),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(keyword);
    });
  }, [exercises, manageSearch]);

  const canSubmitExercises = Boolean(selectedCourse && selectedLesson);
  const isScopeLoading =
    coursesQuery.isLoading ||
    (Boolean(scopeCourseId) && lessonsQuery.isLoading);
  const isExercisesLoading = exercisesQuery.isLoading;
  const requestedMode = searchParams.get("mode");
  const requestedEditId = searchParams.get("edit");
  const handledDeepLinkKeyRef = useRef<string | null>(null);
  const editReturnViewRef = useRef<"form" | "manage">("form");

  useEffect(() => {
    if (requestedMode === "form" || requestedMode === "manage") {
      setActiveView(requestedMode);
    }
  }, [requestedMode]);

  useEffect(() => {
    if (!requestedEditId || !scopeLessonId || exercisesQuery.isLoading) {
      return;
    }

    const deepLinkKey = `${requestedEditId}:${scopeLessonId}`;
    if (handledDeepLinkKeyRef.current === deepLinkKey) {
      return;
    }

    const targetExercise = exercisesLookup.get(requestedEditId);
    handledDeepLinkKeyRef.current = deepLinkKey;

    if (!targetExercise) {
      setStatusMessage(
        "Requested exercise item was not found in the selected lesson.",
      );
      toast.error("Exercise not found", {
        description:
          "Requested exercise item was not found in the selected lesson.",
      });
      return;
    }

    editReturnViewRef.current = requestedMode === "manage" ? "manage" : "form";
    setEditingExercise(targetExercise);
    setActiveView("form");
  }, [
    exercisesLookup,
    exercisesQuery.isLoading,
    requestedEditId,
    requestedMode,
    scopeLessonId,
  ]);

  const toExerciseFormItem = (
    item: IAdminExercise,
  ): CreateExercisesValues["items"][number] => {
    const payload = sanitizeAdminContentPayload(item as unknown) as Record<
      string,
      unknown
    >;

    delete payload.course;
    delete payload.lesson;
    delete payload.type;
    delete payload.section;
    delete payload.title;
    delete payload.order;

    return {
      type: item.type,
      section: normalizeExerciseSection(item.section, item.type),
      order: item.order,
      titleZh: item.title?.zh ?? "",
      titleEn: item.title?.en ?? "",
      audioUrl:
        typeof payload.audio === "string"
          ? payload.audio
          : typeof payload.audioUrl === "string"
            ? payload.audioUrl
            : "",
      payloadJson: stringifyPrettyJson(payload),
    };
  };

  const handleStatusUpdate = (message: string) => {
    setStatusMessage(message);
    toastStatusUpdate(message, {
      infoTitle: "Exercise update",
      errorTitle: "Exercise update failed",
    });
  };

  return (
    <PageScaffold
      title="Exercise Studio"
      description="Create mixed exercise types for one lesson with guided payload controls and backend-compatible validation."
      actions={
        <span className="admin-pill">{exercises.length} exercises loaded</span>
      }
    >
      {activeView !== "manage" ? (
        isScopeLoading ? (
          <AdminCard className="space-y-3">
            <ContentLoadingSkeleton rows={2} compact />
          </AdminCard>
        ) : (
          <ScopeSelectorCard
            title="Scope Selection"
            description="Select course and lesson before creating exercises."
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
            }}
          />
        )
      ) : null}

      {activeView === "form" ? (
        <AdminCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-foreground">
                {editingExercise
                  ? "Update Exercise (Guided Form)"
                  : "Create Exercises (Guided Form)"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {editingExercise
                  ? "Editing selected exercise with guided manual fields."
                  : "Add multiple rows, choose type, then use guided manual fields to build payload safely."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="admin-pill">Guided builder + validators</span>
              {editingExercise ? (
                <button
                  type="button"
                  className="admin-button"
                  onClick={() => {
                    setEditingExercise(null);
                    setActiveView(editReturnViewRef.current);
                  }}
                  disabled={isSubmitting}
                >
                  Cancel Update
                </button>
              ) : null}
            </div>
          </div>

          {!canSubmitExercises ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Select course and lesson from the scope card first.
            </p>
          ) : null}

          <GenericForm<CreateExercisesValues>
            key={`exercise-form-${activeView}-${scopeCourseId || "no-course"}-${scopeLessonId || "no-lesson"}-${manualFormSeed}-${editingExercise?._id ?? "create"}`}
            schema={createExercisesSchema}
            initialValues={{
              items: [
                editingExercise
                  ? toExerciseFormItem(editingExercise)
                  : {
                      ...emptyExerciseItem,
                      order: nextLessonExerciseOrder,
                    },
              ],
            }}
            onSubmit={async (values) => {
              try {
                setIsSubmitting(true);

                const isEditing = Boolean(editingExercise);
                const successMessage = isEditing
                  ? "Exercise item updated successfully."
                  : `${values.items.length} exercise item(s) created successfully.`;

                if (!selectedCourse || !selectedLesson) {
                  throw new Error("Please select course and lesson first");
                }

                await runCrudActionToast(
                  async () => {
                    const rows = editingExercise
                      ? values.items.slice(0, 1)
                      : values.items;

                    for (const [index, item] of rows.entries()) {
                      const effectiveType = editingExercise
                        ? editingExercise.type
                        : item.type;
                      const parsedPayload = parseJsonObject(item.payloadJson);

                      const audioFromField = item.audioUrl.trim();
                      const audioFromPayload =
                        typeof parsedPayload.audio === "string"
                          ? parsedPayload.audio.trim()
                          : typeof parsedPayload.audioUrl === "string"
                            ? parsedPayload.audioUrl.trim()
                            : "";

                      const resolvedAudio = audioFromField || audioFromPayload;
                      if (resolvedAudio) {
                        parsedPayload.audio = resolvedAudio;
                        delete parsedPayload.audioUrl;
                      }

                      const missingKeys = EXERCISE_REQUIRED_PAYLOAD_KEYS[
                        effectiveType
                      ].filter((key) => {
                        const value = parsedPayload[key];
                        if (value == null) return true;
                        if (typeof value === "string" && !value.trim()) {
                          return true;
                        }
                        return false;
                      });

                      if (missingKeys.length > 0) {
                        throw new Error(
                          `Exercise #${index + 1} (${item.type}) missing payload keys: ${missingKeys.join(", ")}`,
                        );
                      }

                      const validation = validateExercisePayload(
                        effectiveType,
                        parsedPayload,
                      );
                      if (validation.errors.length > 0) {
                        throw new Error(
                          `Exercise #${index + 1} (${effectiveType}) ${formatPayloadValidationErrors(validation.errors)}`,
                        );
                      }

                      const payload = {
                        ...parsedPayload,
                        course: selectedCourse._id,
                        lesson: selectedLesson._id,
                        type: effectiveType,
                        section: item.section,
                        title: {
                          zh: item.titleZh,
                          en: item.titleEn,
                        },
                        order: item.order,
                      };

                      if (editingExercise) {
                        await updateAdminExerciseData(
                          editingExercise._id,
                          payload,
                          accessToken,
                        );
                      } else {
                        await createAdminExerciseData(payload, accessToken);
                      }
                    }
                  },
                  {
                    action: isEditing ? "update" : "create",
                    loadingTitle: isEditing
                      ? "Updating exercise"
                      : "Creating exercises",
                    loadingDescription: isEditing
                      ? "Saving exercise changes..."
                      : "Saving exercise items...",
                    successTitle: isEditing
                      ? "Exercise updated"
                      : "Exercises created",
                    successDescription: successMessage,
                    errorTitle: "Exercise save failed",
                    errorDescription: (error) => toErrorMessage(error),
                  },
                );

                await queryClient.invalidateQueries({
                  queryKey: ["admin", "exercises"],
                });

                if (editingExercise) {
                  setStatusMessage(successMessage);
                  setEditingExercise(null);
                  setActiveView(editReturnViewRef.current);
                } else {
                  setStatusMessage(successMessage);
                  setManualFormSeed((seed) => seed + 1);
                }
              } catch (error) {
                const message = toErrorMessage(error);
                setStatusMessage(message);
              } finally {
                setIsSubmitting(false);
              }
            }}
          >
            {editingExercise ? null : (
              <ExerciseLessonAutoFillPanel
                disabled={!canSubmitExercises || isSubmitting}
                onStatus={handleStatusUpdate}
              />
            )}

            <FieldArray<CreateExercisesValues> name={"items" as const}>
              {(exerciseArray) => (
                <div className="space-y-4">
                  {editingExercise ? null : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="admin-button"
                        onClick={() => {
                          const hsk3Rows = HSK3_EXERCISE_ROW_SEQUENCE.map(
                            ({ type, section }, offset) => ({
                              ...emptyExerciseItem,
                              type,
                              section,
                              order: nextLessonExerciseOrder + offset,
                              payloadJson: getExercisePayloadTemplate(type),
                            }),
                          );

                          exerciseArray.replace(hsk3Rows);

                          handleStatusUpdate(
                            "Loaded HSK3 exercise row set in the required 8-row order.",
                          );
                        }}
                        disabled={isSubmitting}
                      >
                        Add HSK3 Exercise Set
                      </button>

                      <button
                        type="button"
                        className="admin-button"
                        onClick={() => {
                          const hsk4Rows = HSK4_EXERCISE_ROW_SEQUENCE.map(
                            ({ type, section }, offset) => ({
                              ...emptyExerciseItem,
                              type,
                              section,
                              order: nextLessonExerciseOrder + offset,
                              payloadJson: getExercisePayloadTemplate(type),
                            }),
                          );

                          exerciseArray.replace(hsk4Rows);

                          handleStatusUpdate(
                            "Loaded HSK4 exercise row set in the required 9-row order.",
                          );
                        }}
                        disabled={isSubmitting}
                      >
                        Add HSK4 Exercise Set
                      </button>
                    </div>
                  )}

                  {exerciseArray.fields.map((field, index) => (
                    <ExerciseRowCard
                      key={field.id}
                      index={index}
                      editorMode="guided"
                      isEditing={editingExercise !== null}
                      canRemove={
                        editingExercise === null &&
                        exerciseArray.fields.length > 1 &&
                        !isSubmitting
                      }
                      accessToken={accessToken}
                      onRemove={() => exerciseArray.remove(index)}
                      onStatus={handleStatusUpdate}
                    />
                  ))}

                  <div className="flex flex-wrap gap-2">
                    {editingExercise ? null : (
                      <button
                        type="button"
                        className="admin-button gap-2"
                        onClick={() => {
                          const highestDraftOrder = exerciseArray.fields.reduce(
                            (max, field) => {
                              const current = Number(field.order);
                              if (!Number.isFinite(current)) {
                                return max;
                              }
                              return Math.max(max, current);
                            },
                            nextLessonExerciseOrder - 1,
                          );

                          exerciseArray.append({
                            ...emptyExerciseItem,
                            order: highestDraftOrder + 1,
                          });
                        }}
                        disabled={isSubmitting}
                      >
                        <Plus size={14} /> Add Exercise Row
                      </button>
                    )}
                    <button
                      type="submit"
                      className="admin-button admin-button-primary"
                      disabled={!canSubmitExercises || isSubmitting}
                    >
                      {isSubmitting
                        ? editingExercise
                          ? "Updating..."
                          : "Creating..."
                        : editingExercise
                          ? "Update Exercise"
                          : "Create Exercises"}
                    </button>
                  </div>
                </div>
              )}
            </FieldArray>
          </GenericForm>
        </AdminCard>
      ) : null}

      {activeView === "manage" ? (
        <AdminCard className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-foreground">
              Manage Existing Content
            </h3>
            <span className="admin-pill">Edit / Delete</span>
          </div>

          <ManageFilterPanel
            searchValue={manageSearch}
            onSearchChange={setManageSearch}
            resultCount={filteredExercises.length}
            totalCount={exercises.length}
            placeholder="Search exercise title, type, section, or order..."
            beforeSearch={
              <label className="block">
                <span className="mb-1 inline-block text-[10px] font-black uppercase tracking-widest text-muted-foreground/80">
                  Course Filter
                </span>
                <select
                  value={scopeCourseId}
                  onChange={(event) => {
                    setScopeCourseId(event.target.value);
                    setManageSearch("");
                    setEditingExercise(null);
                  }}
                  className={manageFilterSelectClass}
                >
                  <option value="">All courses</option>
                  {courseOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            }
            afterSearch={
              <label className="block">
                <span className="mb-1 inline-block text-[10px] font-black uppercase tracking-widest text-muted-foreground/80">
                  Lesson Filter
                </span>
                <select
                  value={scopeLessonId}
                  onChange={(event) => {
                    setScopeLessonId(event.target.value);
                    setManageSearch("");
                    setEditingExercise(null);
                  }}
                  disabled={!scopeCourseId}
                  className={manageFilterSelectClass}
                >
                  <option value="">
                    {scopeCourseId ? "All lessons" : "Select course first"}
                  </option>
                  {(scopeCourseId ? lessonOptions : []).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            }
            courseLabel={activeCourseLabel}
            lessonLabel={activeLessonLabel}
          />

          {isExercisesLoading ? (
            <ContentLoadingSkeleton rows={4} />
          ) : exercises.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No exercises found for selected scope.
            </p>
          ) : filteredExercises.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No exercises match the current search.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredExercises.map((item) => (
                <div
                  key={item._id}
                  className="admin-subtle-card border border-border/40 bg-background/60 p-4 shadow-sm backdrop-blur-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        #{item.order} {item.title.en}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.type} - {item.section}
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
                        ]}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="admin-button"
                        disabled={isDeletingExercise || isSubmitting}
                        onClick={() => {
                          const { courseId, lessonId } =
                            resolveContentScopeIds(item);

                          applyScope({
                            courseId: courseId || scopeCourseId,
                            lessonId: lessonId || scopeLessonId,
                            readingId: "",
                          });
                          editReturnViewRef.current = "manage";
                          setEditingExercise(item);
                          setStatusMessage("");
                          setActiveView("form");
                        }}
                      >
                        Edit
                      </button>
                      <DestructiveActionButton
                        disabled={isDeletingExercise || isSubmitting}
                        onClick={() => setPendingDeleteExercise(item)}
                        isPending={
                          isDeletingExercise &&
                          pendingDeleteExercise?._id === item._id
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : null}

      <ConfirmActionDialog
        open={Boolean(pendingDeleteExercise)}
        title="Delete exercise item?"
        description={
          pendingDeleteExercise
            ? `This will permanently delete \"${pendingDeleteExercise.title.en || pendingDeleteExercise.title.zh}\".`
            : "This action cannot be undone."
        }
        confirmLabel="Delete"
        isConfirming={isDeletingExercise}
        onOpenChange={(open) => {
          if (!open && !isDeletingExercise) {
            setPendingDeleteExercise(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteExercise) {
            return;
          }

          try {
            setIsDeletingExercise(true);
            await runCrudActionToast(
              () =>
                deleteAdminExerciseData(pendingDeleteExercise._id, accessToken),
              {
                action: "delete",
                loadingTitle: "Deleting exercise",
                loadingDescription: "Removing exercise item permanently...",
                successTitle: "Exercise deleted",
                successDescription: "Exercise item deleted successfully.",
                errorTitle: "Delete failed",
                errorDescription: (error) => toErrorMessage(error),
              },
            );

            await queryClient.invalidateQueries({
              queryKey: ["admin", "exercises"],
            });

            if (editingExercise?._id === pendingDeleteExercise._id) {
              setEditingExercise(null);
            }

            setStatusMessage("Exercise item deleted successfully.");
            setPendingDeleteExercise(null);
          } catch (error) {
            const message = toErrorMessage(error);
            setStatusMessage(message);
          } finally {
            setIsDeletingExercise(false);
          }
        }}
      />
    </PageScaffold>
  );
}
