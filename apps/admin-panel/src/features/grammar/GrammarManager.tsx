import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import { GenericForm } from "@repo/forms";
import type { IGrammar, ILesson, IReading } from "@repo/types";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { generateGrammarLessonAudioInFirestore } from "@/features/content/services/firestore-lesson-audio-generation.service";
import {
  useAdminCoursesFirestoreQuery,
  useAdminGrammarFirestoreQuery,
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
  toReadingOptions,
} from "@/features/content/shared/helpers";
import { GrammarAutoFillPanel } from "@/features/grammar/GrammarFormAutomation";
import { GrammarItemsFormSection } from "@/features/grammar/GrammarItemsFormSection";
import {
  analyzeGrammarCoursePasteText,
  buildGrammarCourseItemsFromPaste,
  GRAMMAR_COURSE_JSON_FORMAT_EXAMPLE,
} from "@/features/grammar/grammarAutoFill";
import {
  createGrammarSchema,
  emptyGrammarItem,
  type CreateGrammarValues,
} from "@/features/grammar/schemas";
import {
  createAdminGrammarData,
  deleteAdminGrammarData,
  fetchAdminGrammarData,
  updateAdminGrammarData,
} from "@/features/grammar/services/admin-grammar-data.service";
import { GrammarCourseDraftEditor } from "@/features/grammar/GrammarCourseDraftEditor";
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

type GrammarManagerProps = {
  accessToken: string;
};

const COURSE_BULK_BATCH_SIZE = 50;
const COURSE_BULK_MAX_PARALLEL_LESSONS = 2;
const COURSE_BULK_PARALLEL_THRESHOLD = 3;

type GrammarCourseLessonDraft = CourseBulkLessonItems<
  CreateGrammarValues["items"][number]
>;

export function GrammarManager({ accessToken }: GrammarManagerProps) {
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
  const [editingGrammar, setEditingGrammar] = useState<IGrammar | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingLessonAudio, setIsGeneratingLessonAudio] = useState(false);
  const [generateCourseAudio, setGenerateCourseAudio] = useState(false);
  const [forceRegenerateAudio, setForceRegenerateAudio] = useState(false);
  const [pendingDeleteGrammar, setPendingDeleteGrammar] =
    useState<IGrammar | null>(null);
  const [isDeletingGrammar, setIsDeletingGrammar] = useState(false);
  const [courseBulkPasteText, setCourseBulkPasteText] = useState("");
  const [isUploadingCourseBulk, setIsUploadingCourseBulk] = useState(false);
  const [courseDraftLessonItems, setCourseDraftLessonItems] = useState<
    GrammarCourseLessonDraft[] | null
  >(null);
  const [courseLessonDraftItems, setCourseLessonDraftItems] = useState<
    CreateGrammarValues["items"] | null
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

  const courseReadingsQuery = useAdminReadingsFirestoreQuery(
    {
      course: scopeCourseId || undefined,
      sort: "order",
      limit: 2000,
    },
    {
      enabled: Boolean(scopeCourseId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const grammarQuery = useAdminGrammarFirestoreQuery(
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
  const readings = scopeLessonId ? (readingsQuery.data ?? []) : [];
  const courseReadings = scopeCourseId ? (courseReadingsQuery.data ?? []) : [];
  const grammarItems = grammarQuery.data ?? [];
  const grammarLookup = useMemo(
    () => new Map(grammarItems.map((item) => [item._id, item])),
    [grammarItems],
  );

  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);
  const lessonOptions = useMemo(() => toLessonOptions(lessons), [lessons]);
  const readingOptions = useMemo(() => toReadingOptions(readings), [readings]);
  const courseReadingOptionsByLessonOrder = useMemo(() => {
    const lessonOrderById = new Map(
      lessons.map((lesson) => [lesson._id, lesson.order]),
    );
    const grouped: Record<number, IReading[]> = {};

    for (const reading of courseReadings) {
      const lessonId = resolveLinkedId(reading.lesson);
      if (!lessonId) continue;

      const lessonOrder = lessonOrderById.get(lessonId);
      if (!lessonOrder) continue;

      if (!grouped[lessonOrder]) {
        grouped[lessonOrder] = [];
      }

      grouped[lessonOrder].push(reading);
    }

    return Object.fromEntries(
      Object.entries(grouped).map(([lessonOrder, lessonReadings]) => [
        Number(lessonOrder),
        toReadingOptions(lessonReadings),
      ]),
    ) as Record<number, ReturnType<typeof toReadingOptions>>;
  }, [courseReadings, lessons]);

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

  const grammarSummaryItems = useMemo(
    () =>
      grammarItems.map((item) => ({
        id: item._id,
        label: `#${item.order} ${item.title}`,
      })),
    [grammarItems],
  );

  const courseBulkPreview = useMemo(
    () => analyzeGrammarCoursePasteText(courseBulkPasteText),
    [courseBulkPasteText],
  );

  const canSubmitGrammar = Boolean(selectedCourse && selectedLesson);
  const isCourseDraftMode =
    !editingGrammar && Boolean(courseDraftLessonItems?.length);
  const canGenerateGrammarAudio = Boolean(
    selectedCourse && (generateCourseAudio || selectedLesson),
  );
  const isScopeLoading =
    coursesQuery.isLoading ||
    (Boolean(scopeCourseId) && lessonsQuery.isLoading) ||
    (Boolean(scopeLessonId) && readingsQuery.isLoading);
  const isGrammarLoading = grammarQuery.isLoading;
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
    if (!requestedEditId || !scopeLessonId || grammarQuery.isLoading) {
      return;
    }

    const deepLinkKey = `${requestedEditId}:${scopeLessonId}`;
    if (handledDeepLinkKeyRef.current === deepLinkKey) {
      return;
    }

    const targetGrammar = grammarLookup.get(requestedEditId);
    handledDeepLinkKeyRef.current = deepLinkKey;

    if (!targetGrammar) {
      setStatusMessage(
        "Requested grammar item was not found in the selected lesson.",
      );
      toast.error("Grammar not found", {
        description:
          "Requested grammar item was not found in the selected lesson.",
      });
      return;
    }

    editReturnViewRef.current = requestedMode === "manage" ? "manage" : "form";
    setEditingGrammar(targetGrammar);
    setActiveView("form");
  }, [
    grammarLookup,
    grammarQuery.isLoading,
    requestedEditId,
    requestedMode,
    scopeLessonId,
  ]);

  const handleGenerateLessonExampleAudio = async () => {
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
        id: `grammar-audio-${selectedCourse._id}`,
        loadingTitle: generateCourseAudio
          ? "Grammar example course audio sync in progress"
          : "Grammar example audio sync in progress",
      });
      const { result, targetLessons, requestFailures } =
        await runLessonAudioSync({
          scope: "grammar-example",
          courseId: selectedCourse._id,
          lessons,
          selectedLesson: selectedLesson ?? undefined,
          generateCourseAudio,
          forceRegenerateAudio,
          runLessonAudio: (payload) =>
            generateGrammarLessonAudioInFirestore(payload, accessToken),
          onStatus: setStatusMessage,
          onProgress: (message) => {
            progressToast?.update(message);
          },
          courseFailureMessage:
            "Grammar example course audio sync failed for all lesson requests.",
        });

      const summary = formatLessonAudioGenerationSummary(result);
      const lessonRequestSummary = generateCourseAudio
        ? ` • ${targetLessons.length - requestFailures.length}/${targetLessons.length} lesson requests succeeded`
        : "";
      const message = `${generateCourseAudio ? "Grammar example course audio sync" : "Grammar example audio sync"}: ${summary}${lessonRequestSummary}${forceRegenerateAudio ? " • force regenerate on" : ""}`;
      setStatusMessage(message);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "grammar"],
      });

      if (result.failed > 0 || requestFailures.length > 0) {
        const firstFailure = requestFailures[0];
        progressToast?.error(
          `${generateCourseAudio ? "Grammar example course audio" : "Grammar example audio"} sync completed with issues`,
          firstFailure
            ? `${message} • First request error: ${firstFailure}`
            : message,
        );
      } else {
        progressToast?.success(
          `${generateCourseAudio ? "Grammar example course audio" : "Grammar example audio"} sync completed`,
          message,
        );
      }
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      if (progressToast) {
        progressToast.error(
          `${generateCourseAudio ? "Grammar example course audio" : "Grammar example audio"} sync failed`,
          message,
        );
      } else {
        toast.error(
          `${generateCourseAudio ? "Grammar example course audio" : "Grammar example audio"} sync failed`,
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
        "No lessons found in this course. Create lessons first, then upload grammar points.",
      );
    }

    const lessonItems = buildGrammarCourseItemsFromPaste(courseBulkPasteText);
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
      toast.error("Grammar course upload blocked", {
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
        id: `grammar-course-bulk-${selectedCourse._id}`,
        loadingTitle: "Grammar course upload in progress",
      });

      progressToast.update(
        `Preparing ${lessonItems.length} lesson(s) for chunked upload...`,
      );

      const result = await runCourseBulkImport({
        contentType: "grammar",
        course: selectedCourse,
        lessonItems,
        batchSize: COURSE_BULK_BATCH_SIZE,
        executionMode,
        maxParallelLessons: COURSE_BULK_MAX_PARALLEL_LESSONS,
        accessToken,
        onProgress: (progress) => {
          progressToast?.update(
            formatCourseBulkImportProgress("Grammar", progress),
          );
        },
      });

      const summary = formatCourseBulkImportSummary(result);

      if (result.failedRequests > 0 || result.itemErrors > 0) {
        progressToast.error(
          "Grammar course upload completed with issues",
          summary,
        );
      } else {
        progressToast.success("Grammar course upload completed", summary);
      }

      setStatusMessage(`Grammar course upload completed. ${summary}`);
      setCourseBulkPasteText("");
      setCourseDraftLessonItems(null);
      setCourseLessonDraftItems(null);
      setManualFormSeed((seed) => seed + 1);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "grammar"],
      });
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);

      if (progressToast) {
        progressToast.error("Grammar course upload failed", message);
      } else {
        toast.error("Grammar course upload failed", {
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
        `Auto-filled whole course draft with ${lessonItems.length} lesson(s) and ${totalItems} grammar point(s). Scroll and review all lessons in editable form sections, then upload.`,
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
          `No grammar items found for lesson order ${selectedLesson.order} in pasted JSON.`,
        );
      }

      setCourseLessonDraftItems(
        matchedLesson.items.map((item, index) => ({
          ...item,
          order: index + 1,
          reading: item.reading || "",
        })),
      );
      setCourseDraftLessonItems(null);
      setManualFormSeed((seed) => seed + 1);
      setStatusMessage(
        `Auto-filled lesson ${selectedLesson.order} draft with ${matchedLesson.items.length} grammar point(s). Review and save when ready.`,
      );
    } catch (error) {
      setStatusMessage(toErrorMessage(error));
    }
  };

  const handleStatusUpdate = (message: string) => {
    setStatusMessage(message);
    toastStatusUpdate(message, {
      infoTitle: "Grammar update",
      errorTitle: "Grammar update failed",
    });
  };

  return (
    <PageScaffold
      title="Grammar Studio"
      description="Paste strict JSON and auto-fill structured forms for quick editing."
      actions={
        <span className="admin-pill">
          {grammarItems.length} grammar points loaded
        </span>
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
                onClick={handleGenerateLessonExampleAudio}
                disabled={
                  !canGenerateGrammarAudio ||
                  isSubmitting ||
                  isGeneratingLessonAudio ||
                  isUploadingCourseBulk
                }
              >
                {isGeneratingLessonAudio
                  ? generateCourseAudio
                    ? "Generating Course Example Audio..."
                    : "Generating Lesson Example Audio..."
                  : generateCourseAudio
                    ? "Generate Course Example Audio"
                    : "Generate Lesson Example Audio"}
              </button>
              {editingGrammar ? (
                <button
                  type="button"
                  className="admin-button"
                  onClick={() => {
                    setEditingGrammar(null);
                    setActiveView(editReturnViewRef.current);
                  }}
                  disabled={isSubmitting || isUploadingCourseBulk}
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

          {editingGrammar ? null : (
            <>
              {selectedCourse && lessons.length === 0 ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Create all lessons in this course first. Course-level grammar
                  upload maps data by lesson order.
                </p>
              ) : null}

              <CourseBulkUploadPanel
                title="Course Bulk Upload (Grammar JSON)"
                description="Paste lesson-mapped JSON to upload grammar for multiple lessons with chunked requests and progress tracking."
                formatModalTitle="Grammar Course JSON Format"
                formatModalDescription="Use strict JSON with lessons[].lessonOrder and lessons[].items[] to upload one full course."
                formatExample={GRAMMAR_COURSE_JSON_FORMAT_EXAMPLE}
                value={courseBulkPasteText}
                onValueChange={setCourseBulkPasteText}
                lessonCount={courseBulkPreview.lessons.length}
                itemCount={courseBulkPreview.itemCount}
                previewError={courseBulkPreview.errorMessage}
                actionLabel="Upload Grammar For Course"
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
                <GrammarCourseDraftEditor
                  lessons={courseDraftLessonItems}
                  accessToken={accessToken}
                  formSeed={manualFormSeed}
                  readingOptionsByLessonOrder={
                    courseReadingOptionsByLessonOrder
                  }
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
            title="Existing grammar points for this lesson"
            lessonSelected={Boolean(selectedLesson)}
            isLoading={isGrammarLoading}
            items={grammarSummaryItems}
            emptyMessage="No grammar points found for this lesson."
            promptMessage="Select course and lesson to see current grammar points."
          />

          {isCourseDraftMode ? null : (
            <GenericForm<CreateGrammarValues>
              key={`grammar-form-${manualFormSeed}-${editingGrammar?._id ?? "create"}`}
              schema={createGrammarSchema}
              initialValues={
                editingGrammar
                  ? {
                      items: [
                        {
                          reading: editingGrammar.reading ?? "",
                          title: editingGrammar.title,
                          order: editingGrammar.order,
                          explanation: editingGrammar.explanation,
                          structure: editingGrammar.structure,
                          examples: editingGrammar.examples?.map(
                            (example, index) => ({
                              textZh: example.textZh,
                              textPinyin: example.textPinyin ?? "",
                              textEn: example.textEn,
                              textAudio: example.textAudio ?? "",
                              order: example.order ?? index + 1,
                            }),
                          ) ?? [emptyGrammarItem.examples[0]],
                        },
                      ],
                    }
                  : {
                      items:
                        courseLessonDraftItems &&
                        courseLessonDraftItems.length > 0
                          ? courseLessonDraftItems
                          : [emptyGrammarItem],
                    }
              }
              onSubmit={async (values) => {
                try {
                  setIsSubmitting(true);

                  const successMessage = editingGrammar
                    ? "Grammar item updated successfully."
                    : `${values.items.length} grammar point(s) created successfully.`;

                  if (!selectedCourse || !selectedLesson) {
                    throw new Error("Please select course and lesson first");
                  }

                  if (editingGrammar) {
                    const item = values.items[0];
                    if (!item) {
                      throw new Error("Grammar form row is missing");
                    }

                    await runCrudActionToast(
                      () =>
                        updateAdminGrammarData(
                          editingGrammar._id,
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
                              textPinyin: example.textPinyin,
                              textEn: example.textEn,
                              textAudio: example.textAudio.trim() || undefined,
                              order: example.order,
                            })),
                          },
                          accessToken,
                        ),
                      {
                        action: "update",
                        loadingTitle: "Updating grammar",
                        loadingDescription: "Saving grammar changes...",
                        successTitle: "Grammar updated",
                        successDescription:
                          "Grammar item updated successfully.",
                        errorTitle: "Grammar save failed",
                        errorDescription: (error) => toErrorMessage(error),
                      },
                    );

                    setEditingGrammar(null);
                    setActiveView(editReturnViewRef.current);
                  } else {
                    await runCrudActionToast(
                      async () => {
                        for (const item of values.items) {
                          await createAdminGrammarData(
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
                                textPinyin: example.textPinyin,
                                textEn: example.textEn,
                                textAudio:
                                  example.textAudio.trim() || undefined,
                                order: example.order,
                              })),
                            },
                            accessToken,
                          );
                        }
                      },
                      {
                        action: "create",
                        loadingTitle: "Creating grammar points",
                        loadingDescription: "Saving grammar items...",
                        successTitle: "Grammar created",
                        successDescription: `${values.items.length} grammar point(s) created successfully.`,
                        errorTitle: "Grammar save failed",
                        errorDescription: (error) => toErrorMessage(error),
                      },
                    );

                    setManualFormSeed((seed) => seed + 1);
                    setCourseLessonDraftItems(null);
                  }

                  setStatusMessage(successMessage);

                  await queryClient.invalidateQueries({
                    queryKey: ["admin", "grammar"],
                  });
                } catch (error) {
                  const message = toErrorMessage(error);
                  setStatusMessage(message);
                } finally {
                  setIsSubmitting(false);
                }
              }}
            >
              {editingGrammar ? null : (
                <GrammarAutoFillPanel
                  disabled={
                    !canSubmitGrammar || isSubmitting || isUploadingCourseBulk
                  }
                  onStatus={handleStatusUpdate}
                />
              )}

              <GrammarItemsFormSection
                accessToken={accessToken}
                disableMutations={isSubmitting || isUploadingCourseBulk}
                lockStructure={editingGrammar !== null}
                showAddItemButton={!editingGrammar}
                readingFieldMode="select"
                readingOptions={readingOptions}
                readingPlaceholder={
                  scopeLessonId
                    ? "Not linked to a reading"
                    : "Select lesson first"
                }
                readingDisabled={!scopeLessonId}
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="admin-button admin-button-primary"
                  disabled={
                    !canSubmitGrammar || isSubmitting || isUploadingCourseBulk
                  }
                >
                  {isSubmitting
                    ? editingGrammar
                      ? "Updating..."
                      : "Saving..."
                    : editingGrammar
                      ? "Update Grammar"
                      : "Save Grammar"}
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
              Manage Existing Grammar
            </h3>
            <span className="admin-pill">Edit / Delete</span>
          </div>

          <ManageFilterPanel
            searchValue={manageSearch}
            onSearchChange={setManageSearch}
            resultCount={filteredGrammar.length}
            totalCount={grammarItems.length}
            placeholder="Search grammar title, structure, explanation..."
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
                    setEditingGrammar(null);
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
                    setEditingGrammar(null);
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

          {isGrammarLoading ? (
            <ContentLoadingSkeleton rows={4} />
          ) : grammarItems.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No grammar items found for selected scope.
            </p>
          ) : filteredGrammar.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No grammar items match the current search.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredGrammar.map((item, index) => (
                <div
                  key={item._id}
                  className="admin-reveal admin-subtle-card border border-border/40 bg-linear-to-br from-white via-cyan-50/20 to-sky-50/30 p-4 shadow-sm backdrop-blur-sm dark:border-sky-500/30 dark:from-slate-950 dark:via-slate-900 dark:to-sky-950/30"
                  style={{ animationDelay: `${index * 42}ms` }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-sky-800 dark:text-sky-200">
                        #{item.order} {item.title}
                      </p>
                      <p className="text-xs text-stone-600 dark:text-muted-foreground">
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
                        disabled={isDeletingGrammar || isSubmitting}
                        onClick={() => {
                          const { courseId, lessonId } =
                            resolveContentScopeIds(item);

                          applyScope({
                            courseId: courseId || scopeCourseId,
                            lessonId: lessonId || scopeLessonId,
                            readingId: "",
                          });
                          editReturnViewRef.current = "manage";
                          setEditingGrammar(item);
                          setStatusMessage("");
                          setActiveView("form");
                        }}
                      >
                        Edit
                      </button>
                      <DestructiveActionButton
                        disabled={isDeletingGrammar || isSubmitting}
                        onClick={() => setPendingDeleteGrammar(item)}
                        isPending={
                          isDeletingGrammar &&
                          pendingDeleteGrammar?._id === item._id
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
        open={Boolean(pendingDeleteGrammar)}
        title="Delete grammar item?"
        description={
          pendingDeleteGrammar
            ? `This will permanently delete \"${pendingDeleteGrammar.title}\".`
            : "This action cannot be undone."
        }
        confirmLabel="Delete"
        isConfirming={isDeletingGrammar}
        onOpenChange={(open) => {
          if (!open && !isDeletingGrammar) {
            setPendingDeleteGrammar(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteGrammar) {
            return;
          }

          try {
            setIsDeletingGrammar(true);
            await runCrudActionToast(
              () =>
                deleteAdminGrammarData(pendingDeleteGrammar._id, accessToken),
              {
                action: "delete",
                loadingTitle: "Deleting grammar point",
                loadingDescription: "Removing grammar item permanently...",
                successTitle: "Grammar deleted",
                successDescription: "Grammar item deleted successfully.",
                errorTitle: "Delete failed",
                errorDescription: (error) => toErrorMessage(error),
              },
            );

            await queryClient.invalidateQueries({
              queryKey: ["admin", "grammar"],
            });

            if (editingGrammar?._id === pendingDeleteGrammar._id) {
              setEditingGrammar(null);
            }

            setStatusMessage("Grammar item deleted successfully.");
            setPendingDeleteGrammar(null);
          } catch (error) {
            const message = toErrorMessage(error);
            setStatusMessage(message);
          } finally {
            setIsDeletingGrammar(false);
          }
        }}
      />
    </PageScaffold>
  );
}

