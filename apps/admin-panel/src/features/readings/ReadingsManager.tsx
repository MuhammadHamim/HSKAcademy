import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import { GenericForm } from "@repo/forms";
import type { ILesson, IReading } from "@repo/types";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { generateReadingLessonAudioInFirestore } from "@/features/content/services/firestore-lesson-audio-generation.service";
import {
  useAdminCoursesFirestoreQuery,
  useAdminLessonsFirestoreQuery,
  useAdminReadingsFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import { ConfirmActionDialog } from "@/features/content/shared/ConfirmActionDialog";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import { CourseBulkUploadPanel } from "@/features/content/shared/CourseBulkUploadPanel";
import { DestructiveActionButton } from "@/features/content/shared/DestructiveActionButton";
import { LessonContentSummaryCard } from "@/features/content/shared/LessonContentSummaryCard";
import {
  type CourseBulkLessonItems,
  findMissingLessonOrders,
  formatCourseBulkImportProgress,
  formatCourseBulkImportSummary,
  runCourseBulkImport,
} from "@/features/content/shared/courseBulkImport";
import {
  ManageFilterPanel,
  ParentScopeBadges,
} from "@/features/content/shared/ManageViewDecor";
import { ScopeSelectorCard } from "@/features/content/shared/ScopeSelectorCard";
import {
  copyText,
  findCourseById,
  findLessonById,
  formatLessonAudioGenerationSummary,
  resolveContentScopeIds,
  resolveLinkedId,
  toCourseOptions,
  toErrorMessage,
  toLessonOptions,
} from "@/features/content/shared/helpers";
import {
  analyzeReadingCoursePasteText,
  buildReadingCourseItemsFromPaste,
  READING_COURSE_JSON_FORMAT_EXAMPLE,
} from "@/features/readings/readingAutoFill";
import {
  ReadingAutoFillPanel,
  ReadingDraftMissingNotice,
} from "@/features/readings/ReadingFormAutomation";
import {
  createReadingsSchema,
  emptyReadingItem,
  type CreateReadingsValues,
} from "@/features/readings/schemas";
import {
  createAdminReadingData,
  deleteAdminReadingData,
  fetchAdminReadingData,
  updateAdminReadingData,
} from "@/features/readings/services/admin-reading-data.service";
import { ReadingCourseDraftEditor } from "@/features/readings/ReadingCourseDraftEditor";
import { ReadingItemsFormSection } from "@/features/readings/ReadingItemsFormSection";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import {
  createProgressToast,
  runCrudActionToast,
  toastStatusUpdate,
} from "@/lib/toast-feedback";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";
import { runLessonAudioSync } from "@/features/content/shared/lessonAudioSync";

type ReadingsManagerProps = {
  accessToken: string;
};

const COURSE_BULK_BATCH_SIZE = 50;
const COURSE_BULK_MAX_PARALLEL_LESSONS = 2;
const COURSE_BULK_PARALLEL_THRESHOLD = 3;

type ReadingCourseLessonDraft = CourseBulkLessonItems<
  CreateReadingsValues["items"][number]
>;

export function ReadingsManager({ accessToken }: ReadingsManagerProps) {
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
  const [editingReading, setEditingReading] = useState<IReading | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingLessonAudio, setIsGeneratingLessonAudio] = useState(false);
  const [generateCourseAudio, setGenerateCourseAudio] = useState(false);
  const [forceRegenerateAudio, setForceRegenerateAudio] = useState(false);
  const [pendingDeleteReading, setPendingDeleteReading] =
    useState<IReading | null>(null);
  const [isDeletingReading, setIsDeletingReading] = useState(false);
  const [courseBulkPasteText, setCourseBulkPasteText] = useState("");
  const [isUploadingCourseBulk, setIsUploadingCourseBulk] = useState(false);
  const [courseDraftLessonItems, setCourseDraftLessonItems] = useState<
    ReadingCourseLessonDraft[] | null
  >(null);
  const [courseLessonDraftItems, setCourseLessonDraftItems] = useState<
    CreateReadingsValues["items"] | null
  >(null);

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

  const readingsQuery = useAdminReadingsFirestoreQuery(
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
  const readings = readingsQuery.data ?? [];
  const readingsLookup = useMemo(
    () => new Map(readings.map((item) => [item._id, item])),
    [readings],
  );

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

  const canSubmitReading = Boolean(selectedCourse && selectedLesson);
  const isCourseDraftMode =
    !editingReading && Boolean(courseDraftLessonItems?.length);
  const canGenerateReadingAudio = Boolean(
    selectedCourse && (generateCourseAudio || selectedLesson),
  );
  const isScopeLoading =
    coursesQuery.isLoading ||
    (Boolean(scopeCourseId) && lessonsQuery.isLoading);
  const isReadingsLoading = readingsQuery.isLoading;
  const filteredReadings = useMemo(() => {
    const keyword = manageSearch.trim().toLowerCase();
    if (!keyword) {
      return readings;
    }

    return readings.filter((item) => {
      const haystack = [item.titleEn, item.titleZh, String(item.order)]
        .join(" ")
        .toLowerCase();

      return haystack.includes(keyword);
    });
  }, [manageSearch, readings]);

  const readingSummaryItems = useMemo(
    () =>
      readings.map((item) => ({
        id: item._id,
        label: `#${item.order} ${item.titleEn || item.titleZh}`,
      })),
    [readings],
  );

  const courseBulkPreview = useMemo(
    () => analyzeReadingCoursePasteText(courseBulkPasteText),
    [courseBulkPasteText],
  );

  const requestedMode = searchParams.get("mode");
  const requestedEditId = searchParams.get("edit");
  const handledDeepLinkKeyRef = useRef<string | null>(null);
  const editReturnViewRef = useRef<"form" | "manage">("form");

  useEffect(() => {
    if (requestedMode === "manage" || requestedMode === "form") {
      setActiveView(requestedMode);
    }
  }, [requestedMode]);

  useEffect(() => {
    if (!requestedEditId || !scopeLessonId || readingsQuery.isLoading) {
      return;
    }

    const deepLinkKey = `${requestedEditId}:${scopeLessonId}`;
    if (handledDeepLinkKeyRef.current === deepLinkKey) {
      return;
    }

    const targetReading = readingsLookup.get(requestedEditId);
    handledDeepLinkKeyRef.current = deepLinkKey;

    if (!targetReading) {
      setStatusMessage(
        "Requested reading item was not found in the selected lesson.",
      );
      toast.error("Reading not found", {
        description:
          "Requested reading item was not found in the selected lesson.",
      });
      return;
    }

    editReturnViewRef.current = requestedMode === "manage" ? "manage" : "form";
    setEditingReading(targetReading);
    setActiveView("form");
  }, [
    readingsLookup,
    readingsQuery.isLoading,
    requestedEditId,
    requestedMode,
    scopeLessonId,
  ]);

  const handleGenerateLessonLineAudio = async () => {
    let progressToast: ReturnType<typeof createProgressToast> | null = null;

    if (!selectedCourse || (!generateCourseAudio && !selectedLesson)) {
      const message = generateCourseAudio
        ? "Select course first."
        : "Select course and lesson first.";
      setStatusMessage(message);
      toast.error("Audio generation blocked", {
        description: message,
      });
      return;
    }

    try {
      setIsGeneratingLessonAudio(true);
      progressToast = createProgressToast({
        id: `reading-line-audio-${selectedCourse._id}`,
        loadingTitle: generateCourseAudio
          ? "Reading line course audio sync in progress"
          : "Reading line audio sync in progress",
      });
      const { result, targetLessons, requestFailures } =
        await runLessonAudioSync({
          scope: "reading-line",
          courseId: selectedCourse._id,
          lessons,
          selectedLesson: selectedLesson ?? undefined,
          generateCourseAudio,
          forceRegenerateAudio,
          runLessonAudio: (payload) =>
            generateReadingLessonAudioInFirestore(payload, accessToken),
          onStatus: setStatusMessage,
          onProgress: (message) => {
            progressToast?.update(message);
          },
          courseFailureMessage:
            "Reading line course audio sync failed for all lesson requests.",
        });

      const summary = formatLessonAudioGenerationSummary(result);
      const lessonRequestSummary = generateCourseAudio
        ? ` • ${targetLessons.length - requestFailures.length}/${targetLessons.length} lesson requests succeeded`
        : "";
      const message = `${generateCourseAudio ? "Reading line course audio sync" : "Reading line audio sync"}: ${summary}${lessonRequestSummary}${forceRegenerateAudio ? " • force regenerate on" : ""}`;
      setStatusMessage(message);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "readings"],
      });

      if (result.failed > 0 || requestFailures.length > 0) {
        const firstFailure = requestFailures[0];
        progressToast?.error(
          `${generateCourseAudio ? "Reading line course audio" : "Reading line audio"} sync completed with issues`,
          firstFailure
            ? `${message} • First request error: ${firstFailure}`
            : message,
        );
      } else {
        progressToast?.success(
          `${generateCourseAudio ? "Reading line course audio" : "Reading line audio"} sync completed`,
          message,
        );
      }
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      if (progressToast) {
        progressToast.error(
          `${generateCourseAudio ? "Reading line course audio" : "Reading line audio"} sync failed`,
          message,
        );
      } else {
        toast.error(
          `${generateCourseAudio ? "Reading line course audio" : "Reading line audio"} sync failed`,
          {
            description: message,
          },
        );
      }
    } finally {
      setIsGeneratingLessonAudio(false);
    }
  };

  const resolveCourseLessonItemsFromPaste = () => {
    if (!courseBulkPasteText.trim()) {
      throw new Error("Paste course JSON first.");
    }

    if (courseBulkPreview.errorMessage) {
      throw new Error(courseBulkPreview.errorMessage);
    }

    if (lessons.length === 0) {
      throw new Error(
        "No lessons found in this course. Create lessons first, then upload readings.",
      );
    }

    const lessonItems = buildReadingCourseItemsFromPaste(courseBulkPasteText);
    if (lessonItems.length === 0) {
      throw new Error("No lesson items found in pasted course JSON.");
    }

    const missingLessonOrders = findMissingLessonOrders(
      lessons,
      lessonItems.map((entry) => entry.lessonOrder),
    );

    if (missingLessonOrders.length > 0) {
      throw new Error(
        `Create all referenced lessons before upload. Missing lesson order(s): ${missingLessonOrders.join(", ")}.`,
      );
    }

    return lessonItems;
  };

  const handleCourseBulkUpload = async () => {
    let progressToast: ReturnType<typeof createProgressToast> | null = null;

    if (!selectedCourse) {
      const message = "Select course first.";
      setStatusMessage(message);
      toast.error("Reading course upload blocked", {
        description: message,
      });
      return;
    }

    try {
      const lessonItems =
        courseDraftLessonItems && courseDraftLessonItems.length > 0
          ? courseDraftLessonItems
          : resolveCourseLessonItemsFromPaste();

      setIsUploadingCourseBulk(true);

      const executionMode =
        lessonItems.length >= COURSE_BULK_PARALLEL_THRESHOLD
          ? "parallel"
          : "sequential";

      progressToast = createProgressToast({
        id: `reading-course-bulk-${selectedCourse._id}`,
        loadingTitle: "Reading course upload in progress",
      });

      progressToast.update(
        `Preparing ${lessonItems.length} lesson(s) for chunked upload...`,
      );

      const result = await runCourseBulkImport({
        contentType: "reading",
        course: selectedCourse,
        lessonItems,
        batchSize: COURSE_BULK_BATCH_SIZE,
        executionMode,
        maxParallelLessons: COURSE_BULK_MAX_PARALLEL_LESSONS,
        accessToken,
        onProgress: (progress) => {
          progressToast?.update(
            formatCourseBulkImportProgress("Reading", progress),
          );
        },
      });

      const summary = formatCourseBulkImportSummary(result);

      if (result.failedRequests > 0 || result.itemErrors > 0) {
        progressToast.error(
          "Reading course upload completed with issues",
          summary,
        );
      } else {
        progressToast.success("Reading course upload completed", summary);
      }

      setStatusMessage(`Reading course upload completed. ${summary}`);
      setCourseBulkPasteText("");
      setCourseDraftLessonItems(null);
      setCourseLessonDraftItems(null);
      setManualFormSeed((seed) => seed + 1);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "readings"],
      });
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);

      if (progressToast) {
        progressToast.error("Reading course upload failed", message);
      } else {
        toast.error("Reading course upload failed", {
          description: message,
        });
      }
    } finally {
      setIsUploadingCourseBulk(false);
    }
  };

  const handleAutoFillWholeCourseFromPaste = () => {
    try {
      const lessonItems = resolveCourseLessonItemsFromPaste();
      const totalItems = lessonItems.reduce(
        (sum, lesson) => sum + lesson.items.length,
        0,
      );

      setCourseDraftLessonItems(lessonItems);
      setCourseLessonDraftItems(null);

      setManualFormSeed((seed) => seed + 1);
      setStatusMessage(
        `Auto-filled whole course draft with ${lessonItems.length} lesson(s) and ${totalItems} reading item(s). Scroll and review all lessons in editable form sections, then upload.`,
      );
    } catch (error) {
      setStatusMessage(toErrorMessage(error));
    }
  };

  const handleAutoFillSelectedLessonFromCourse = () => {
    try {
      if (!selectedLesson) {
        throw new Error(
          "Select a lesson first. Lesson auto-fill uses the current lesson scope.",
        );
      }

      const lessonItems = resolveCourseLessonItemsFromPaste();
      const matchedLesson = lessonItems.find(
        (entry) => entry.lessonOrder === selectedLesson.order,
      );

      if (!matchedLesson) {
        throw new Error(
          `No readings found for lesson order ${selectedLesson.order} in pasted JSON.`,
        );
      }

      setCourseLessonDraftItems(
        matchedLesson.items.map((item, index) => ({
          ...item,
          order: index + 1,
        })),
      );
      setCourseDraftLessonItems(null);
      setManualFormSeed((seed) => seed + 1);
      setStatusMessage(
        `Auto-filled lesson ${selectedLesson.order} draft with ${matchedLesson.items.length} reading item(s). Review and save when ready.`,
      );
    } catch (error) {
      setStatusMessage(toErrorMessage(error));
    }
  };

  const handleStatusUpdate = (message: string) => {
    setStatusMessage(message);
    toastStatusUpdate(message, {
      infoTitle: "Reading update",
      errorTitle: "Reading update failed",
    });
  };

  return (
    <PageScaffold
      title="Reading Content Studio"
      description="Select course and lesson, paste strict JSON, and auto-fill form blocks for quick editing."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="admin-pill">{readings.length} readings loaded</span>
          <Link to="/readings/audio" className="admin-button h-8 px-3">
            Reading Audio Assignment
          </Link>
        </div>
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
            description="Always select course and lesson before creating readings."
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
              setCourseDraftLessonItems(null);
              setCourseLessonDraftItems(null);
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
                {editingReading ? "Update Reading" : "Create Readings"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {editingReading
                  ? "Editing selected reading item using the same reusable form."
                  : "Add one or more readings in a single submit. Use plus buttons for additional readings and content blocks."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="admin-pill">
                Audio upload is per audio field
              </span>
              <label className="flex items-center gap-2 rounded-md border border-border/60 bg-card/70 px-3 py-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={generateCourseAudio}
                  onChange={(event) => {
                    setGenerateCourseAudio(event.target.checked);
                  }}
                  disabled={
                    isSubmitting ||
                    isGeneratingLessonAudio ||
                    isUploadingCourseBulk
                  }
                />
                All lessons in course
              </label>
              <label className="flex items-center gap-2 rounded-md border border-border/60 bg-card/70 px-3 py-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={forceRegenerateAudio}
                  onChange={(event) => {
                    setForceRegenerateAudio(event.target.checked);
                  }}
                  disabled={
                    isSubmitting ||
                    isGeneratingLessonAudio ||
                    isUploadingCourseBulk
                  }
                />
                Force regenerate
              </label>
              <button
                type="button"
                className="admin-button admin-button-primary"
                onClick={handleGenerateLessonLineAudio}
                disabled={
                  !canGenerateReadingAudio ||
                  isSubmitting ||
                  isGeneratingLessonAudio ||
                  isUploadingCourseBulk
                }
              >
                {isGeneratingLessonAudio
                  ? generateCourseAudio
                    ? "Generating Course Line Audio..."
                    : "Generating Lesson Line Audio..."
                  : generateCourseAudio
                    ? "Generate Course Line Audio"
                    : "Generate Lesson Line Audio"}
              </button>
              {editingReading ? (
                <button
                  type="button"
                  className="admin-button"
                  onClick={() => {
                    setEditingReading(null);
                    setActiveView(editReturnViewRef.current);
                  }}
                  disabled={isSubmitting || isUploadingCourseBulk}
                >
                  Cancel Update
                </button>
              ) : null}
            </div>
          </div>

          {!canSubmitReading ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Select course and lesson from the scope card first.
            </p>
          ) : null}

          {editingReading ? null : (
            <>
              {selectedCourse && lessons.length === 0 ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Create all lessons in this course first. Course-level reading
                  upload maps data by lesson order.
                </p>
              ) : null}

              <CourseBulkUploadPanel
                title="Course Bulk Upload (Reading JSON)"
                description="Paste lesson-mapped JSON to upload readings for the full course. Pinyin is auto-generated for all reading titles and lines during upload."
                formatModalTitle="Reading Course JSON Format"
                formatModalDescription="Use strict JSON with lessons[].lessonOrder and lessons[].items[] to upload one full course."
                formatExample={READING_COURSE_JSON_FORMAT_EXAMPLE}
                value={courseBulkPasteText}
                onValueChange={setCourseBulkPasteText}
                lessonCount={courseBulkPreview.lessons.length}
                itemCount={courseBulkPreview.itemCount}
                extraPreviewLabel="dialogue line(s)"
                extraPreviewCount={courseBulkPreview.lineCount}
                previewError={courseBulkPreview.errorMessage}
                actionLabel="Upload Readings For Course"
                autoFillCourseLabel="Auto Fill Whole Course Form"
                autoFillCourseDisabled={!selectedCourse}
                onAutoFillCourse={handleAutoFillWholeCourseFromPaste}
                autoFillLessonLabel="Preview Selected Lesson In Form"
                autoFillLessonDisabled={!scopeLessonId}
                onAutoFillLesson={handleAutoFillSelectedLessonFromCourse}
                disabled={
                  !selectedCourse ||
                  isSubmitting ||
                  isGeneratingLessonAudio ||
                  isUploadingCourseBulk
                }
                isUploading={isUploadingCourseBulk}
                onUpload={handleCourseBulkUpload}
              />

              {courseDraftLessonItems && courseDraftLessonItems.length > 0 ? (
                <ReadingCourseDraftEditor
                  lessons={courseDraftLessonItems}
                  accessToken={accessToken}
                  formSeed={manualFormSeed}
                  disabled={
                    !selectedCourse ||
                    isSubmitting ||
                    isGeneratingLessonAudio ||
                    isUploadingCourseBulk
                  }
                  isUploading={isUploadingCourseBulk}
                  onChange={setCourseDraftLessonItems}
                  onUpload={handleCourseBulkUpload}
                  onClear={() => {
                    setCourseDraftLessonItems(null);
                    setCourseLessonDraftItems(null);
                    setManualFormSeed((seed) => seed + 1);
                  }}
                />
              ) : null}
            </>
          )}

          <LessonContentSummaryCard
            title="Existing readings for this lesson"
            lessonSelected={Boolean(selectedLesson)}
            isLoading={isReadingsLoading}
            items={readingSummaryItems}
            emptyMessage="No readings found for this lesson."
            promptMessage="Select course and lesson to see current readings."
          />

          {isCourseDraftMode ? null : (
            <GenericForm<CreateReadingsValues>
              key={`reading-form-${manualFormSeed}-${editingReading?._id ?? "create"}`}
              schema={createReadingsSchema}
              initialValues={
                editingReading
                  ? {
                      items: [
                        {
                          titleZh: editingReading.titleZh,
                          titlePinyin: editingReading.titlePinyin ?? "",
                          titleEn: editingReading.titleEn ?? "",
                          listeningUrl: editingReading.listeningUrl ?? "",
                          order: editingReading.order,
                          content: editingReading.content?.map(
                            (block, index) => ({
                              narrator: block.narrator ?? "",
                              textZh: block.textZh,
                              textPinyin: block.textPinyin ?? "",
                              textEn: block.textEn ?? "",
                              textAudio: block.textAudio ?? "",
                              order: block.order ?? index + 1,
                            }),
                          ) ?? [emptyReadingItem.content[0]],
                        },
                      ],
                    }
                  : {
                      items:
                        courseLessonDraftItems &&
                        courseLessonDraftItems.length > 0
                          ? courseLessonDraftItems
                          : [{ ...emptyReadingItem }],
                    }
              }
              onSubmit={async (values) => {
                try {
                  setIsSubmitting(true);

                  const successMessage = editingReading
                    ? "Reading item updated successfully."
                    : `${values.items.length} reading item(s) saved successfully.`;

                  if (!selectedCourse || !selectedLesson) {
                    throw new Error("Please select course and lesson first");
                  }

                  if (editingReading) {
                    const item = values.items[0];
                    if (!item) {
                      throw new Error("Reading form row is missing");
                    }

                    await runCrudActionToast(
                      () =>
                        updateAdminReadingData(
                          editingReading._id,
                          {
                            course: selectedCourse._id,
                            lesson: selectedLesson._id,
                            titleZh: item.titleZh,
                            titlePinyin: item.titlePinyin,
                            titleEn: item.titleEn,
                            listeningUrl: item.listeningUrl.trim() || undefined,
                            order: item.order,
                            content: item.content.map((block) => ({
                              narrator: block.narrator.trim() || undefined,
                              textZh: block.textZh,
                              textPinyin: block.textPinyin,
                              textEn: block.textEn,
                              textAudio: block.textAudio.trim() || undefined,
                              order: block.order,
                            })),
                          },
                          accessToken,
                        ),
                      {
                        action: "update",
                        loadingTitle: "Updating reading",
                        loadingDescription: "Saving reading changes...",
                        successTitle: "Reading updated",
                        successDescription:
                          "Reading item updated successfully.",
                        errorTitle: "Reading save failed",
                        errorDescription: (error) => toErrorMessage(error),
                      },
                    );

                    setEditingReading(null);
                    setActiveView(editReturnViewRef.current);
                  } else {
                    await runCrudActionToast(
                      async () => {
                        for (const item of values.items) {
                          await createAdminReadingData(
                            {
                              course: selectedCourse._id,
                              lesson: selectedLesson._id,
                              titleZh: item.titleZh,
                              titlePinyin: item.titlePinyin,
                              titleEn: item.titleEn,
                              listeningUrl:
                                item.listeningUrl.trim() || undefined,
                              order: item.order,
                              content: item.content.map((block) => ({
                                narrator: block.narrator.trim() || undefined,
                                textZh: block.textZh,
                                textPinyin: block.textPinyin,
                                textEn: block.textEn,
                                textAudio: block.textAudio.trim() || undefined,
                                order: block.order,
                              })),
                            },
                            accessToken,
                          );
                        }
                      },
                      {
                        action: "create",
                        loadingTitle: "Creating readings",
                        loadingDescription: "Saving reading items...",
                        successTitle: "Readings saved",
                        successDescription: `${values.items.length} reading item(s) saved successfully.`,
                        errorTitle: "Reading save failed",
                        errorDescription: (error) => toErrorMessage(error),
                      },
                    );

                    setManualFormSeed((seed) => seed + 1);
                    setCourseLessonDraftItems(null);
                  }

                  setStatusMessage(successMessage);

                  await queryClient.invalidateQueries({
                    queryKey: ["admin", "readings"],
                  });
                } catch (error) {
                  const message = toErrorMessage(error);
                  setStatusMessage(message);
                } finally {
                  setIsSubmitting(false);
                }
              }}
            >
              {editingReading ? null : (
                <ReadingAutoFillPanel
                  disabled={
                    !canSubmitReading || isSubmitting || isUploadingCourseBulk
                  }
                  onStatus={handleStatusUpdate}
                />
              )}

              <ReadingDraftMissingNotice className="mt-3" />

              <ReadingItemsFormSection
                accessToken={accessToken}
                disableMutations={isSubmitting || isUploadingCourseBulk}
                lockStructure={editingReading !== null}
                showAddItemButton={!editingReading}
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="admin-button admin-button-primary"
                  disabled={
                    !canSubmitReading || isSubmitting || isUploadingCourseBulk
                  }
                >
                  {isSubmitting
                    ? editingReading
                      ? "Updating..."
                      : "Saving..."
                    : editingReading
                      ? "Update Reading"
                      : "Save Readings"}
                </button>
              </div>
            </GenericForm>
          )}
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
            resultCount={filteredReadings.length}
            totalCount={readings.length}
            placeholder="Search reading title or order..."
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
                    setEditingReading(null);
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
                    setEditingReading(null);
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

          {isReadingsLoading ? (
            <ContentLoadingSkeleton rows={4} />
          ) : readings.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No readings found for selected scope.
            </p>
          ) : filteredReadings.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No readings match the current search.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredReadings.map((item, index) => (
                <div
                  key={item._id}
                  className="admin-reveal admin-subtle-card border border-border/40 bg-linear-to-br from-white via-cyan-50/20 to-sky-50/30 p-4 shadow-sm backdrop-blur-sm dark:border-sky-500/30 dark:from-slate-950 dark:via-slate-900 dark:to-sky-950/30"
                  style={{ animationDelay: `${index * 42}ms` }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-sky-800 dark:text-sky-200">
                        #{item.order} {item.titleEn}
                      </p>
                      <p className="text-xs text-stone-600 dark:text-muted-foreground">
                        {item.titleZh}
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
                        disabled={isDeletingReading || isSubmitting}
                        onClick={() => {
                          const { courseId, lessonId } =
                            resolveContentScopeIds(item);

                          applyScope({
                            courseId: courseId || scopeCourseId,
                            lessonId: lessonId || scopeLessonId,
                            readingId: "",
                          });
                          editReturnViewRef.current = "manage";
                          setEditingReading(item);
                          setStatusMessage("");
                          setActiveView("form");
                        }}
                      >
                        Edit
                      </button>
                      <DestructiveActionButton
                        disabled={isDeletingReading || isSubmitting}
                        onClick={() => setPendingDeleteReading(item)}
                        isPending={
                          isDeletingReading &&
                          pendingDeleteReading?._id === item._id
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

      {activeView === "manage" ? (
        <AdminCard className="space-y-3">
          <h3 className="text-lg font-bold text-foreground">
            Existing Reading IDs
          </h3>
          <p className="text-sm text-muted-foreground">
            Use these IDs when linking vocabulary or grammar items to a reading.
          </p>

          {isReadingsLoading ? (
            <ContentLoadingSkeleton rows={3} compact />
          ) : readings.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No readings found for the selected lesson.
            </p>
          ) : (
            <div className="space-y-2">
              {readings.map((reading, index) => (
                <div
                  key={reading._id}
                  className="admin-reveal admin-subtle-card flex flex-wrap items-center justify-between gap-2"
                  style={{ animationDelay: `${index * 36}ms` }}
                >
                  <div>
                    <p className="text-sm font-semibold text-sky-800 dark:text-sky-200">
                      #{reading.order} {reading.titleEn}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {reading.titleZh}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="admin-button text-xs"
                    onClick={async () => {
                      await copyText(reading._id);
                    }}
                  >
                    {reading._id}
                  </button>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      ) : null}

      <ConfirmActionDialog
        open={Boolean(pendingDeleteReading)}
        title="Delete reading item?"
        description={
          pendingDeleteReading
            ? `This will permanently delete \"${pendingDeleteReading.titleEn || pendingDeleteReading.titleZh}\".`
            : "This action cannot be undone."
        }
        confirmLabel="Delete"
        isConfirming={isDeletingReading}
        onOpenChange={(open) => {
          if (!open && !isDeletingReading) {
            setPendingDeleteReading(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteReading) {
            return;
          }

          try {
            setIsDeletingReading(true);
            await runCrudActionToast(
              () =>
                deleteAdminReadingData(pendingDeleteReading._id, accessToken),
              {
                action: "delete",
                loadingTitle: "Deleting reading",
                loadingDescription: "Removing reading item permanently...",
                successTitle: "Reading deleted",
                successDescription: "Reading item deleted successfully.",
                errorTitle: "Delete failed",
                errorDescription: (error) => toErrorMessage(error),
              },
            );

            await queryClient.invalidateQueries({
              queryKey: ["admin", "readings"],
            });

            if (editingReading?._id === pendingDeleteReading._id) {
              setEditingReading(null);
            }

            setStatusMessage("Reading item deleted successfully.");
            setPendingDeleteReading(null);
          } catch (error) {
            const message = toErrorMessage(error);
            setStatusMessage(message);
          } finally {
            setIsDeletingReading(false);
          }
        }}
      />
    </PageScaffold>
  );
}

