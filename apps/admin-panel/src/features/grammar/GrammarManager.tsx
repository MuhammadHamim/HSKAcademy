import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  FieldArray,
  GenericForm,
  SelectField,
  TextField,
  TextareaField,
} from "@repo/forms";
import {
  createAdminContent,
  deleteAdminContent,
  getGrammarLessonAudioJob,
  retryGrammarLessonAudioJob,
  startGrammarLessonAudioJob,
  updateAdminContent,
  useAdminListQuery,
  useCoursesQuery,
} from "@repo/queries";
import type {
  ICourse,
  IGrammar,
  ILesson,
  IReading,
  LessonAudioGenerationJob,
} from "@repo/types";
import { Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { ConfirmActionDialog } from "@/features/content/shared/ConfirmActionDialog";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import { CourseBulkUploadPanel } from "@/features/content/shared/CourseBulkUploadPanel";
import { DestructiveActionButton } from "@/features/content/shared/DestructiveActionButton";
import { LessonContentSummaryCard } from "@/features/content/shared/LessonContentSummaryCard";
import { LivePinyinSync } from "@/features/content/shared/LivePinyinSync";
import {
  findMissingLessonOrders,
  formatCourseBulkImportProgress,
  formatCourseBulkImportSummary,
  runCourseBulkImport,
} from "@/features/content/shared/courseBulkImport";
import {
  ManageFilterPanel,
  ParentScopeBadges,
} from "@/features/content/shared/ManageViewDecor";
import { RichTextEditorField } from "@/features/content/shared/RichTextEditorField";
import { ScopeSelectorCard } from "@/features/content/shared/ScopeSelectorCard";
import {
  copyText,
  findCourseById,
  formatLessonAudioJobProgress,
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
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import {
  createProgressToast,
  runCrudActionToast,
  toastStatusUpdate,
} from "@/lib/toast-feedback";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";

type GrammarManagerProps = {
  accessToken: string;
};

const LESSON_AUDIO_JOB_POLL_INTERVAL_MS = 1500;
const LESSON_AUDIO_JOB_MAX_POLLS = 600;
const COURSE_BULK_BATCH_SIZE = 50;
const COURSE_BULK_MAX_PARALLEL_LESSONS = 2;
const COURSE_BULK_PARALLEL_THRESHOLD = 3;

function sleep(milliseconds: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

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
  const [activeAudioJob, setActiveAudioJob] =
    useState<LessonAudioGenerationJob | null>(null);
  const [pendingDeleteGrammar, setPendingDeleteGrammar] =
    useState<IGrammar | null>(null);
  const [isDeletingGrammar, setIsDeletingGrammar] = useState(false);
  const [courseBulkPasteText, setCourseBulkPasteText] = useState("");
  const [isUploadingCourseBulk, setIsUploadingCourseBulk] = useState(false);
  const [courseLessonDraftItems, setCourseLessonDraftItems] = useState<
    CreateGrammarValues["items"] | null
  >(null);

  const coursesQuery = useCoursesQuery(
    { sort: "order" },
    { staleTime: ADMIN_COURSES_STALE_TIME_MS },
  );

  const lessonsQuery = useAdminListQuery<ILesson[]>(
    "lessons",
    accessToken,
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

  const readingsQuery = useAdminListQuery<IReading[]>(
    "readings",
    accessToken,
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

  const grammarQuery = useAdminListQuery<IGrammar[]>(
    "grammar",
    accessToken,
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

  const courses = (coursesQuery.data ?? []) as ICourse[];
  const lessons = scopeCourseId ? (lessonsQuery.data ?? []) : [];
  const readings = scopeLessonId ? (readingsQuery.data ?? []) : [];
  const grammarItems = grammarQuery.data ?? [];
  const grammarLookup = useMemo(
    () => new Map(grammarItems.map((item) => [item._id, item])),
    [grammarItems],
  );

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
  const manageFilterSelectClass =
    "h-10 w-full rounded-md border border-border/60 bg-white/85 px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10";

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
      const startedJob = await startGrammarLessonAudioJob(
        {
          course: selectedCourse._id,
          ...(generateCourseAudio ? {} : { lesson: selectedLesson?._id }),
          forceRegenerate: forceRegenerateAudio,
        },
        accessToken,
      );

      progressToast = createProgressToast({
        id: `grammar-audio-${startedJob.jobId}`,
        loadingTitle: generateCourseAudio
          ? "Grammar example course audio sync in progress"
          : "Grammar example audio sync in progress",
      });
      progressToast.update(formatLessonAudioJobProgress(startedJob));

      setActiveAudioJob(startedJob);

      let finalJob = startedJob;
      for (
        let pollCount = 0;
        pollCount < LESSON_AUDIO_JOB_MAX_POLLS;
        pollCount += 1
      ) {
        const latestJob = await getGrammarLessonAudioJob(
          startedJob.jobId,
          accessToken,
        );

        finalJob = latestJob;
        setActiveAudioJob(latestJob);
        const progressMessage = formatLessonAudioJobProgress(latestJob);
        setStatusMessage(progressMessage);
        progressToast.update(progressMessage);

        if (latestJob.status === "completed" || latestJob.status === "failed") {
          break;
        }

        await sleep(LESSON_AUDIO_JOB_POLL_INTERVAL_MS);
      }

      if (finalJob.status === "running" || finalJob.status === "queued") {
        throw new Error(
          "Grammar example audio generation job is taking too long. Please retry polling shortly.",
        );
      }

      if (finalJob.status === "failed") {
        throw new Error(
          finalJob.error ?? "Grammar example audio generation job failed.",
        );
      }

      if (!finalJob.result) {
        throw new Error(
          "Grammar example audio generation job completed without a result payload.",
        );
      }

      const result = finalJob.result;

      const summary = formatLessonAudioGenerationSummary(result);
      const message = `${generateCourseAudio ? "Grammar example course audio sync" : "Grammar example audio sync"}: ${summary}${forceRegenerateAudio ? " • force regenerate on" : ""}`;
      setStatusMessage(message);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "grammar"],
      });

      if (result.failed > 0) {
        progressToast?.error(
          `${generateCourseAudio ? "Grammar example course audio" : "Grammar example audio"} sync completed with issues`,
          message,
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

  const handleRetryFailedLessonExampleAudio = async () => {
    if (!activeAudioJob || !selectedCourse) {
      return;
    }

    const progressToast = createProgressToast({
      id: `grammar-retry-${activeAudioJob.jobId}`,
      loadingTitle: "Grammar example retry in progress",
    });

    try {
      setIsGeneratingLessonAudio(true);

      const retriedJob = await retryGrammarLessonAudioJob(
        activeAudioJob.jobId,
        accessToken,
      );

      progressToast.update(formatLessonAudioJobProgress(retriedJob));

      setActiveAudioJob(retriedJob);

      let finalJob = retriedJob;
      for (
        let pollCount = 0;
        pollCount < LESSON_AUDIO_JOB_MAX_POLLS;
        pollCount += 1
      ) {
        const latestJob = await getGrammarLessonAudioJob(
          retriedJob.jobId,
          accessToken,
        );

        finalJob = latestJob;
        setActiveAudioJob(latestJob);
        const progressMessage = formatLessonAudioJobProgress(latestJob);
        setStatusMessage(progressMessage);
        progressToast.update(progressMessage);

        if (latestJob.status === "completed" || latestJob.status === "failed") {
          break;
        }

        await sleep(LESSON_AUDIO_JOB_POLL_INTERVAL_MS);
      }

      if (finalJob.status === "running" || finalJob.status === "queued") {
        throw new Error(
          "Grammar example retry job is taking too long. Please retry polling shortly.",
        );
      }

      if (finalJob.status === "failed") {
        throw new Error(finalJob.error ?? "Grammar example retry job failed.");
      }

      if (!finalJob.result) {
        throw new Error(
          "Grammar example retry job completed without a result payload.",
        );
      }

      const summary = formatLessonAudioGenerationSummary(finalJob.result);
      const message = `Grammar example failed-audio retry completed: ${summary}`;
      setStatusMessage(message);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "grammar"],
      });

      if (finalJob.result.failed > 0) {
        progressToast.error(
          "Grammar example retry completed with issues",
          message,
        );
      } else {
        progressToast.success("Grammar example retry completed", message);
      }
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      progressToast.error("Grammar example retry failed", message);
    } finally {
      setIsGeneratingLessonAudio(false);
    }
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

  const handleAutoFillSelectedLessonFromCourse = () => {
    try {
      if (!selectedLesson) {
        throw new Error(
          "Select a lesson first. Lesson auto-fill uses the current lesson scope.",
        );
      }

      if (!courseBulkPasteText.trim()) {
        throw new Error("Paste course JSON first.");
      }

      if (courseBulkPreview.errorMessage) {
        throw new Error(courseBulkPreview.errorMessage);
      }

      const lessonItems = buildGrammarCourseItemsFromPaste(courseBulkPasteText);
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
      setManualFormSeed((seed) => seed + 1);
      setStatusMessage(
        `Auto-filled lesson ${selectedLesson.order} draft with ${matchedLesson.items.length} grammar point(s). Review and save when ready.`,
      );
    } catch (error) {
      setStatusMessage(toErrorMessage(error));
    }
  };

  const hasRetriableAudioFailures =
    Boolean(activeAudioJob) &&
    activeAudioJob?.status === "completed" &&
    (activeAudioJob.result?.failed ?? activeAudioJob.progress.failed) > 0;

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
              setCourseLessonDraftItems(null);
              setManageSearch("");
              setStatusMessage("");
              setActiveAudioJob(null);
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
              {hasRetriableAudioFailures ? (
                <button
                  type="button"
                  className="admin-button"
                  onClick={handleRetryFailedLessonExampleAudio}
                  disabled={
                    isGeneratingLessonAudio ||
                    isSubmitting ||
                    isUploadingCourseBulk
                  }
                >
                  Retry Failed Audio
                </button>
              ) : null}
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
                autoFillLessonLabel="Auto Fill Current Lesson"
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
                            textEn: example.textEn,
                            textPinyin: example.textPinyin,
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
                      updateAdminContent(
                        "grammar",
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
                            textEn: example.textEn,
                            textPinyin: example.textPinyin,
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
                      successDescription: "Grammar item updated successfully.",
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

            <FieldArray<CreateGrammarValues> name={"items" as const}>
              {(grammarArray) => (
                <div className="space-y-4">
                  {grammarArray.fields.map((field, grammarIndex) => (
                    <div
                      key={field.id}
                      className="rounded-md border border-border/50 bg-card/60 p-4"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-foreground">
                          Grammar #{grammarIndex + 1}
                        </h4>
                        <button
                          type="button"
                          className="admin-button h-8 w-full px-2 sm:w-auto"
                          onClick={() => grammarArray.remove(grammarIndex)}
                          disabled={
                            isSubmitting ||
                            isUploadingCourseBulk ||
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
                          placeholder={
                            scopeLessonId
                              ? "Not linked to a reading"
                              : "Select lesson first"
                          }
                          disabled={!scopeLessonId}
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
                              {exampleArray.fields.map(
                                (exampleField, exampleIndex) => (
                                  <div
                                    key={exampleField.id}
                                    className="rounded-md border border-border/40 bg-card p-3"
                                  >
                                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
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
                                          isSubmitting ||
                                          isUploadingCourseBulk ||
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
                                disabled={
                                  editingGrammar !== null ||
                                  isSubmitting ||
                                  isUploadingCourseBulk
                                }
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
                        disabled={isSubmitting || isUploadingCourseBulk}
                      >
                        <Plus size={14} /> Add Grammar Point
                      </button>
                    )}
                    <button
                      type="submit"
                      className="admin-button admin-button-primary"
                      disabled={
                        !canSubmitGrammar ||
                        isSubmitting ||
                        isUploadingCourseBulk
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
                deleteAdminContent(
                  "grammar",
                  pendingDeleteGrammar._id,
                  accessToken,
                ),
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
