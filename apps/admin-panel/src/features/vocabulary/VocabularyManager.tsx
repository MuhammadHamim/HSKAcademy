import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FieldArray, GenericForm, SelectField, TextField } from "@repo/forms";
import {
  createAdminContent,
  deleteAdminContent,
  getVocabularyLessonAudioJob,
  retryVocabularyLessonAudioJob,
  startVocabularyLessonAudioJob,
  updateAdminContent,
  useAdminListQuery,
  useCoursesQuery,
} from "@repo/queries";
import type {
  ICourse,
  ILesson,
  IReading,
  IVocabulary,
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
import { ScopeSelectorCard } from "@/features/content/shared/ScopeSelectorCard";
import {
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
import {
  analyzeVocabularyCoursePasteText,
  buildVocabularyCourseItemsFromPaste,
  VOCABULARY_COURSE_JSON_FORMAT_EXAMPLE,
} from "@/features/vocabulary/vocabularyAutoFill";
import {
  createVocabularySchema,
  emptyVocabularyItem,
  type CreateVocabularyValues,
} from "@/features/vocabulary/schemas";
import { VocabularyAutoFillPanel } from "@/features/vocabulary/VocabularyFormAutomation";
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

type VocabularyManagerProps = {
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

export function VocabularyManager({ accessToken }: VocabularyManagerProps) {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const scopeLessonId = useCurriculumScopeStore((state) => state.lessonId);
  const scopeReadingId = useCurriculumScopeStore((state) => state.readingId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const setScopeLessonId = useCurriculumScopeStore((state) => state.setLesson);
  const setScopeReadingId = useCurriculumScopeStore(
    (state) => state.setReading,
  );
  const applyScope = useCurriculumScopeStore((state) => state.applyScope);
  const [manualFormSeed, setManualFormSeed] = useState(0);
  const [, setStatusMessage] = useState("");
  const [manageSearch, setManageSearch] = useState("");
  const [activeView, setActiveView] = useState<"form" | "manage">("form");
  const [editingVocabulary, setEditingVocabulary] =
    useState<IVocabulary | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingLessonAudio, setIsGeneratingLessonAudio] = useState(false);
  const [generateCourseAudio, setGenerateCourseAudio] = useState(false);
  const [forceRegenerateAudio, setForceRegenerateAudio] = useState(false);
  const [activeAudioJob, setActiveAudioJob] =
    useState<LessonAudioGenerationJob | null>(null);
  const [pendingDeleteVocabulary, setPendingDeleteVocabulary] =
    useState<IVocabulary | null>(null);
  const [isDeletingVocabulary, setIsDeletingVocabulary] = useState(false);
  const [courseBulkPasteText, setCourseBulkPasteText] = useState("");
  const [isUploadingCourseBulk, setIsUploadingCourseBulk] = useState(false);
  const [courseLessonDraftItems, setCourseLessonDraftItems] = useState<
    CreateVocabularyValues["items"] | null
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

  const vocabularyQuery = useAdminListQuery<IVocabulary[]>(
    "vocabulary",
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
  const vocabulary = vocabularyQuery.data ?? [];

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
  const vocabularyLookup = useMemo(
    () => new Map(vocabulary.map((item) => [item._id, item])),
    [vocabulary],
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

  const filteredVocabulary = useMemo(() => {
    const keyword = manageSearch.trim().toLowerCase();
    if (!keyword) {
      return vocabulary;
    }

    return vocabulary.filter((item) => {
      const haystack = [
        item.titleEn,
        item.titleZh,
        item.pinyin,
        item.partsOfSpeech,
        String(item.order),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(keyword);
    });
  }, [manageSearch, vocabulary]);

  const courseBulkPreview = useMemo(
    () => analyzeVocabularyCoursePasteText(courseBulkPasteText),
    [courseBulkPasteText],
  );

  const canSubmitVocabulary = Boolean(selectedCourse && selectedLesson);
  const canGenerateVocabularyAudio = Boolean(
    selectedCourse && (generateCourseAudio || selectedLesson),
  );
  const isScopeLoading =
    coursesQuery.isLoading ||
    (Boolean(scopeCourseId) && lessonsQuery.isLoading) ||
    (Boolean(scopeLessonId) && readingsQuery.isLoading);
  const isVocabularyLoading = vocabularyQuery.isLoading;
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
    if (!requestedEditId || !scopeLessonId || vocabularyQuery.isLoading) {
      return;
    }

    const deepLinkKey = `${requestedEditId}:${scopeLessonId}`;
    if (handledDeepLinkKeyRef.current === deepLinkKey) {
      return;
    }

    const targetVocabulary = vocabularyLookup.get(requestedEditId);
    handledDeepLinkKeyRef.current = deepLinkKey;

    if (!targetVocabulary) {
      setStatusMessage(
        "Requested vocabulary item was not found in the selected lesson.",
      );
      toast.error("Vocabulary not found", {
        description:
          "Requested vocabulary item was not found in the selected lesson.",
      });
      return;
    }

    editReturnViewRef.current = requestedMode === "manage" ? "manage" : "form";
    setEditingVocabulary(targetVocabulary);
    setActiveView("form");
  }, [
    vocabularyLookup,
    vocabularyQuery.isLoading,
    requestedEditId,
    requestedMode,
    scopeLessonId,
  ]);

  const handleGenerateLessonAudio = async () => {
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
      const startedJob = await startVocabularyLessonAudioJob(
        {
          course: selectedCourse._id,
          ...(generateCourseAudio ? {} : { lesson: selectedLesson?._id }),
          forceRegenerate: forceRegenerateAudio,
        },
        accessToken,
      );

      progressToast = createProgressToast({
        id: `vocabulary-audio-${startedJob.jobId}`,
        loadingTitle: generateCourseAudio
          ? "Vocabulary course audio sync in progress"
          : "Vocabulary lesson audio sync in progress",
      });
      progressToast.update(formatLessonAudioJobProgress(startedJob));

      setActiveAudioJob(startedJob);

      let finalJob = startedJob;
      for (
        let pollCount = 0;
        pollCount < LESSON_AUDIO_JOB_MAX_POLLS;
        pollCount += 1
      ) {
        const latestJob = await getVocabularyLessonAudioJob(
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
          "Vocabulary audio generation job is taking too long. Please retry polling shortly.",
        );
      }

      if (finalJob.status === "failed") {
        throw new Error(
          finalJob.error ?? "Vocabulary audio generation job failed.",
        );
      }

      if (!finalJob.result) {
        throw new Error(
          "Vocabulary audio generation job completed without a result payload.",
        );
      }

      const result = finalJob.result;

      const summary = formatLessonAudioGenerationSummary(result);
      const message = `${generateCourseAudio ? "Vocabulary course audio sync" : "Vocabulary lesson audio sync"}: ${summary}${forceRegenerateAudio ? " • force regenerate on" : ""}`;
      setStatusMessage(message);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "vocabulary"],
      });

      if (result.failed > 0) {
        progressToast?.error(
          `${generateCourseAudio ? "Vocabulary course audio" : "Vocabulary audio"} sync completed with issues`,
          message,
        );
      } else {
        progressToast?.success(
          `${generateCourseAudio ? "Vocabulary course audio" : "Vocabulary audio"} sync completed`,
          message,
        );
      }
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      if (progressToast) {
        progressToast.error(
          `${generateCourseAudio ? "Vocabulary course audio" : "Vocabulary audio"} sync failed`,
          message,
        );
      } else {
        toast.error(
          `${generateCourseAudio ? "Vocabulary course audio" : "Vocabulary audio"} sync failed`,
          {
            description: message,
          },
        );
      }
    } finally {
      setIsGeneratingLessonAudio(false);
    }
  };

  const handleRetryFailedLessonAudio = async () => {
    if (!activeAudioJob || !selectedCourse) {
      return;
    }

    const progressToast = createProgressToast({
      id: `vocabulary-retry-${activeAudioJob.jobId}`,
      loadingTitle: "Vocabulary audio retry in progress",
    });

    try {
      setIsGeneratingLessonAudio(true);

      const retriedJob = await retryVocabularyLessonAudioJob(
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
        const latestJob = await getVocabularyLessonAudioJob(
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
          "Vocabulary retry job is taking too long. Please retry polling shortly.",
        );
      }

      if (finalJob.status === "failed") {
        throw new Error(finalJob.error ?? "Vocabulary retry job failed.");
      }

      if (!finalJob.result) {
        throw new Error(
          "Vocabulary retry job completed without a result payload.",
        );
      }

      const summary = formatLessonAudioGenerationSummary(finalJob.result);
      const message = `Vocabulary failed-audio retry completed: ${summary}`;
      setStatusMessage(message);

      await queryClient.invalidateQueries({
        queryKey: ["admin", "vocabulary"],
      });

      if (finalJob.result.failed > 0) {
        progressToast.error("Vocabulary retry completed with issues", message);
      } else {
        progressToast.success("Vocabulary retry completed", message);
      }
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      progressToast.error("Vocabulary retry failed", message);
    } finally {
      setIsGeneratingLessonAudio(false);
    }
  };

  const handleCourseBulkUpload = async () => {
    let progressToast: ReturnType<typeof createProgressToast> | null = null;

    if (!selectedCourse) {
      const message = "Select course first.";
      setStatusMessage(message);
      toast.error("Vocabulary course upload blocked", {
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
          "No lessons found in this course. Create lessons first, then upload vocabulary.",
        );
      }

      const lessonItems =
        buildVocabularyCourseItemsFromPaste(courseBulkPasteText);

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
        id: `vocabulary-course-bulk-${selectedCourse._id}`,
        loadingTitle: "Vocabulary course upload in progress",
      });

      progressToast.update(
        `Preparing ${lessonItems.length} lesson(s) for chunked upload...`,
      );

      const result = await runCourseBulkImport({
        contentType: "vocabulary",
        course: selectedCourse,
        lessonItems,
        batchSize: COURSE_BULK_BATCH_SIZE,
        executionMode,
        maxParallelLessons: COURSE_BULK_MAX_PARALLEL_LESSONS,
        accessToken,
        onProgress: (progress) => {
          progressToast?.update(
            formatCourseBulkImportProgress("Vocabulary", progress),
          );
        },
      });

      const summary = formatCourseBulkImportSummary(result);

      if (result.failedRequests > 0 || result.itemErrors > 0) {
        progressToast.error(
          "Vocabulary course upload completed with issues",
          summary,
        );
      } else {
        progressToast.success("Vocabulary course upload completed", summary);
      }

      setStatusMessage(`Vocabulary course upload completed. ${summary}`);
      setCourseBulkPasteText("");

      await queryClient.invalidateQueries({
        queryKey: ["admin", "vocabulary"],
      });
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);

      if (progressToast) {
        progressToast.error("Vocabulary course upload failed", message);
      } else {
        toast.error("Vocabulary course upload failed", {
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

      const lessonItems = buildVocabularyCourseItemsFromPaste(
        courseBulkPasteText,
      );
      const matchedLesson = lessonItems.find(
        (entry) => entry.lessonOrder === selectedLesson.order,
      );

      if (!matchedLesson) {
        throw new Error(
          `No vocabulary items found for lesson order ${selectedLesson.order} in pasted JSON.`,
        );
      }

      setCourseLessonDraftItems(
        matchedLesson.items.map((item, index) => ({
          ...item,
          reading: item.reading || scopeReadingId,
          order: index + 1,
        })),
      );
      setManualFormSeed((seed) => seed + 1);
      setStatusMessage(
        `Auto-filled lesson ${selectedLesson.order} draft with ${matchedLesson.items.length} vocabulary item(s). Review and save when ready.`,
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
      infoTitle: "Vocabulary update",
      errorTitle: "Vocabulary update failed",
    });
  };

  return (
    <PageScaffold
      title="Vocabulary Studio"
      description="Paste strict JSON and auto-fill structured rows with pinyin and ordering."
      actions={
        <span className="admin-pill">
          {vocabulary.length} vocabulary loaded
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
            description="Select course and lesson. Optionally select a reading to prefill linkage while creating vocabulary."
            courseOptions={courseOptions}
            lessonOptions={lessonOptions}
            readingOptions={readingOptions}
            includeReading
            initialCourseId={scopeCourseId}
            initialLessonId={scopeLessonId}
            initialReadingId={scopeReadingId}
            onCourseChange={(courseId) => {
              setScopeCourseId(courseId);
            }}
            onLessonChange={(lessonId) => {
              setScopeLessonId(lessonId);
            }}
            onReadingChange={(readingId) => {
              setScopeReadingId(readingId);
            }}
            onApply={(scope) => {
              applyScope({
                courseId: scope.course,
                lessonId: scope.lesson,
                readingId: scope.reading ?? "",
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
                {editingVocabulary ? "Update Vocabulary" : "Create Vocabulary"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {editingVocabulary
                  ? "Editing selected vocabulary item using the same reusable form."
                  : "Paste JSON to auto-fill rows, then fine-tune entries before saving."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="admin-pill">
                Audio upload is available in each row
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
                onClick={handleGenerateLessonAudio}
                disabled={
                  !canGenerateVocabularyAudio ||
                  isSubmitting ||
                  isGeneratingLessonAudio ||
                  isUploadingCourseBulk
                }
              >
                {isGeneratingLessonAudio
                  ? generateCourseAudio
                    ? "Generating Course Audio..."
                    : "Generating Lesson Audio..."
                  : generateCourseAudio
                    ? "Generate Course Audio"
                    : "Generate Lesson Audio"}
              </button>
              {hasRetriableAudioFailures ? (
                <button
                  type="button"
                  className="admin-button"
                  onClick={handleRetryFailedLessonAudio}
                  disabled={
                    isGeneratingLessonAudio ||
                    isSubmitting ||
                    isUploadingCourseBulk
                  }
                >
                  Retry Failed Audio
                </button>
              ) : null}
              {editingVocabulary ? (
                <button
                  type="button"
                  className="admin-button"
                  onClick={() => {
                    setEditingVocabulary(null);
                    setActiveView(editReturnViewRef.current);
                  }}
                  disabled={isSubmitting || isUploadingCourseBulk}
                >
                  Cancel Update
                </button>
              ) : null}
            </div>
          </div>

          {!canSubmitVocabulary ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Select course and lesson from the scope card first.
            </p>
          ) : null}

          {editingVocabulary ? null : (
            <>
              {selectedCourse && lessons.length === 0 ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Create all lessons in this course first. Course-level
                  vocabulary upload maps data by lesson order.
                </p>
              ) : null}

              <CourseBulkUploadPanel
                title="Course Bulk Upload (Vocabulary JSON)"
                description="Paste lesson-mapped JSON to upload vocabulary for multiple lessons with chunked requests and progress tracking."
                formatModalTitle="Vocabulary Course JSON Format"
                formatModalDescription="Use strict JSON with lessons[].lessonOrder and lessons[].items[] to upload one full course."
                formatExample={VOCABULARY_COURSE_JSON_FORMAT_EXAMPLE}
                value={courseBulkPasteText}
                onValueChange={setCourseBulkPasteText}
                lessonCount={courseBulkPreview.lessons.length}
                itemCount={courseBulkPreview.itemCount}
                previewError={courseBulkPreview.errorMessage}
                actionLabel="Upload Vocabulary For Course"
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

          <GenericForm<CreateVocabularyValues>
            key={`vocabulary-form-${manualFormSeed}-${editingVocabulary?._id ?? "create"}`}
            schema={createVocabularySchema}
            initialValues={
              editingVocabulary
                ? {
                    items: [
                      {
                        reading: editingVocabulary.reading ?? scopeReadingId,
                        titleZh: editingVocabulary.titleZh,
                        pinyin: editingVocabulary.pinyin,
                        titleEn: editingVocabulary.titleEn,
                        partsOfSpeech: editingVocabulary.partsOfSpeech,
                        audioUrl: editingVocabulary.audioUrl ?? "",
                        order: editingVocabulary.order,
                      },
                    ],
                  }
                : {
                    items:
                      courseLessonDraftItems && courseLessonDraftItems.length > 0
                        ? courseLessonDraftItems
                        : [
                            {
                              ...emptyVocabularyItem,
                              reading: scopeReadingId,
                            },
                          ],
                  }
            }
            onSubmit={async (values) => {
              try {
                setIsSubmitting(true);

                const successMessage = editingVocabulary
                  ? "Vocabulary item updated successfully."
                  : `${values.items.length} vocabulary item(s) created successfully.`;

                if (!selectedCourse || !selectedLesson) {
                  throw new Error("Please select course and lesson first");
                }

                if (editingVocabulary) {
                  const item = values.items[0];
                  if (!item) {
                    throw new Error("Vocabulary form row is missing");
                  }

                  await runCrudActionToast(
                    () =>
                      updateAdminContent(
                        "vocabulary",
                        editingVocabulary._id,
                        {
                          course: selectedCourse._id,
                          lesson: selectedLesson._id,
                          reading: item.reading || scopeReadingId || undefined,
                          titleZh: item.titleZh,
                          pinyin: item.pinyin,
                          titleEn: item.titleEn,
                          partsOfSpeech: item.partsOfSpeech,
                          audioUrl: item.audioUrl.trim() || undefined,
                          order: item.order,
                        },
                        accessToken,
                      ),
                    {
                      action: "update",
                      loadingTitle: "Updating vocabulary",
                      loadingDescription: "Saving vocabulary changes...",
                      successTitle: "Vocabulary updated",
                      successDescription:
                        "Vocabulary item updated successfully.",
                      errorTitle: "Vocabulary save failed",
                      errorDescription: (error) => toErrorMessage(error),
                    },
                  );

                  setEditingVocabulary(null);
                  setActiveView(editReturnViewRef.current);
                } else {
                  await runCrudActionToast(
                    async () => {
                      for (const item of values.items) {
                        await createAdminContent(
                          "vocabulary",
                          {
                            course: selectedCourse._id,
                            lesson: selectedLesson._id,
                            reading:
                              item.reading || scopeReadingId || undefined,
                            titleZh: item.titleZh,
                            pinyin: item.pinyin,
                            titleEn: item.titleEn,
                            partsOfSpeech: item.partsOfSpeech,
                            audioUrl: item.audioUrl.trim() || undefined,
                            order: item.order,
                          },
                          accessToken,
                        );
                      }
                    },
                    {
                      action: "create",
                      loadingTitle: "Creating vocabulary",
                      loadingDescription: "Saving vocabulary items...",
                      successTitle: "Vocabulary created",
                      successDescription: `${values.items.length} vocabulary item(s) created successfully.`,
                      errorTitle: "Vocabulary save failed",
                      errorDescription: (error) => toErrorMessage(error),
                    },
                  );

                  setManualFormSeed((seed) => seed + 1);
                  setCourseLessonDraftItems(null);
                }

                setStatusMessage(successMessage);

                await queryClient.invalidateQueries({
                  queryKey: ["admin", "vocabulary"],
                });
              } catch (error) {
                const message = toErrorMessage(error);
                setStatusMessage(message);
              } finally {
                setIsSubmitting(false);
              }
            }}
          >
            {editingVocabulary ? null : (
              <VocabularyAutoFillPanel
                disabled={
                  !canSubmitVocabulary || isSubmitting || isUploadingCourseBulk
                }
                defaultReading={scopeReadingId}
                onStatus={handleStatusUpdate}
              />
            )}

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
                            isSubmitting ||
                            isUploadingCourseBulk ||
                            editingVocabulary !== null ||
                            vocabularyArray.fields.length === 1
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="admin-form-grid">
                        <LivePinyinSync<CreateVocabularyValues>
                          sourceName={`items.${index}.titleZh` as never}
                          targetName={`items.${index}.pinyin` as never}
                        />

                        <SelectField<CreateVocabularyValues>
                          name={`items.${index}.reading` as never}
                          label="Reading (Optional)"
                          options={readingOptions}
                          placeholder={
                            scopeLessonId
                              ? "Use selected scope reading"
                              : "Select lesson first"
                          }
                          disabled={!scopeLessonId}
                          className="xl:col-span-4"
                        />
                        <TextField<CreateVocabularyValues>
                          name={`items.${index}.titleZh` as never}
                          label="Word ZH"
                          className="xl:col-span-3"
                        />
                        <TextField<CreateVocabularyValues>
                          name={`items.${index}.pinyin` as never}
                          label="Pinyin"
                          className="xl:col-span-3"
                        />
                        <TextField<CreateVocabularyValues>
                          name={`items.${index}.order` as never}
                          type="number"
                          label="Order"
                          className="xl:col-span-2"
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
                    </div>
                  ))}

                  <div className="flex flex-wrap gap-2">
                    {editingVocabulary ? null : (
                      <button
                        type="button"
                        className="admin-button gap-2"
                        onClick={() => {
                          vocabularyArray.append({
                            ...emptyVocabularyItem,
                            reading: scopeReadingId,
                            order: vocabularyArray.fields.length + 1,
                          });
                        }}
                        disabled={isSubmitting || isUploadingCourseBulk}
                      >
                        <Plus size={14} /> Add Vocabulary Row
                      </button>
                    )}
                    <button
                      type="submit"
                      className="admin-button admin-button-primary"
                      disabled={
                        !canSubmitVocabulary ||
                        isSubmitting ||
                        isUploadingCourseBulk
                      }
                    >
                      {isSubmitting
                        ? editingVocabulary
                          ? "Updating..."
                          : "Creating..."
                        : editingVocabulary
                          ? "Update Vocabulary"
                          : "Create Vocabulary"}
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
              Manage Existing Vocabulary
            </h3>
            <span className="admin-pill">Edit / Delete</span>
          </div>

          <ManageFilterPanel
            searchValue={manageSearch}
            onSearchChange={setManageSearch}
            resultCount={filteredVocabulary.length}
            totalCount={vocabulary.length}
            placeholder="Search word, pinyin, EN meaning, or part of speech..."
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
                    setEditingVocabulary(null);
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
                    setEditingVocabulary(null);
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

          {isVocabularyLoading ? (
            <ContentLoadingSkeleton rows={4} />
          ) : vocabulary.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No vocabulary found for selected scope.
            </p>
          ) : filteredVocabulary.length === 0 ? (
            <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
              No vocabulary matches the current search.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredVocabulary.map((item) => (
                <div
                  key={item._id}
                  className="admin-subtle-card border border-border/40 bg-white/60 p-4 shadow-sm backdrop-blur-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        #{item.order} {item.titleEn}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.titleZh} · {item.pinyin}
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
                        disabled={isDeletingVocabulary || isSubmitting}
                        onClick={() => {
                          const { courseId, lessonId, readingId } =
                            resolveContentScopeIds(item);

                          applyScope({
                            courseId: courseId || scopeCourseId,
                            lessonId: lessonId || scopeLessonId,
                            readingId,
                          });
                          editReturnViewRef.current = "manage";
                          setEditingVocabulary(item);
                          setStatusMessage("");
                          setActiveView("form");
                        }}
                      >
                        Edit
                      </button>
                      <DestructiveActionButton
                        disabled={isDeletingVocabulary || isSubmitting}
                        onClick={() => setPendingDeleteVocabulary(item)}
                        isPending={
                          isDeletingVocabulary &&
                          pendingDeleteVocabulary?._id === item._id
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
        open={Boolean(pendingDeleteVocabulary)}
        title="Delete vocabulary item?"
        description={
          pendingDeleteVocabulary
            ? `This will permanently delete \"${pendingDeleteVocabulary.titleEn}\" from the selected lesson.`
            : "This action cannot be undone."
        }
        confirmLabel="Delete"
        isConfirming={isDeletingVocabulary}
        onOpenChange={(open) => {
          if (!open && !isDeletingVocabulary) {
            setPendingDeleteVocabulary(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteVocabulary) {
            return;
          }

          try {
            setIsDeletingVocabulary(true);
            await runCrudActionToast(
              () =>
                deleteAdminContent(
                  "vocabulary",
                  pendingDeleteVocabulary._id,
                  accessToken,
                ),
              {
                action: "delete",
                loadingTitle: "Deleting vocabulary",
                loadingDescription: "Removing vocabulary item permanently...",
                successTitle: "Vocabulary deleted",
                successDescription: "Vocabulary item deleted successfully.",
                errorTitle: "Delete failed",
                errorDescription: (error) => toErrorMessage(error),
              },
            );

            await queryClient.invalidateQueries({
              queryKey: ["admin", "vocabulary"],
            });

            if (editingVocabulary?._id === pendingDeleteVocabulary._id) {
              setEditingVocabulary(null);
            }

            setStatusMessage("Vocabulary item deleted successfully.");
            setPendingDeleteVocabulary(null);
          } catch (error) {
            const message = toErrorMessage(error);
            setStatusMessage(message);
          } finally {
            setIsDeletingVocabulary(false);
          }
        }}
      />
    </PageScaffold>
  );
}
