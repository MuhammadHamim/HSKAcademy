import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  findUploadedAudio,
  updateLesson,
  uploadMedia,
  useAdminListQuery,
  useCoursesQuery,
} from "@repo/queries";
import type { ICourse, ILesson } from "@repo/types";
import { Link } from "react-router";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import {
  findCourseById,
  formatFileSize,
  getStatusBannerClass,
  toCourseOptions,
  toErrorMessage,
  toLessonOptions,
} from "@/features/content/shared/helpers";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";

type LessonsAudioManagerProps = {
  accessToken: string;
};

type PendingAudioUpload = {
  id: string;
  file: File;
};

type UploadTaskStatus = "queued" | "checking" | "uploading" | "failed";

type UploadTaskState = {
  status: UploadTaskStatus;
  attempts: number;
  error: string;
};

type UploadProgressState = {
  total: number;
  completed: number;
  succeeded: number;
  failed: number;
};

type UploadedLessonAudioDraft = {
  id: string;
  fileName: string;
  size: number;
  url: string;
  lessonId: string;
  detectedLessonOrder: number | null;
  autoAssigned: boolean;
  autoAssignNote: string;
  hasExistingAudio: boolean;
};

type SaveDraftResult =
  | {
      draft: UploadedLessonAudioDraft;
      ok: true;
    }
  | {
      draft: UploadedLessonAudioDraft;
      ok: false;
      error: string;
    };

const AUDIO_EXTENSION_PATTERN = /\.(mp3|m4a|wav|aac|ogg|webm|flac)$/i;
const LESSON_AUDIO_FILENAME_PATTERN = /^(\d{1,3})(?:[^0-9].*)?$/;
const AUDIO_UPLOAD_CONCURRENCY = 3;
const AUDIO_SAVE_CONCURRENCY = 4;
const LESSON_AUDIO_UPLOAD_SOURCE = "admin-panel";
const LESSON_AUDIO_UPLOAD_PURPOSE = "lessons-bulk-listening-audio";

function isAudioFile(file: File) {
  return (
    file.type.startsWith("audio/") || AUDIO_EXTENSION_PATTERN.test(file.name)
  );
}

function createUploadId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseLessonOrderFromFileName(fileName: string): number | null {
  const baseName = fileName.replace(/\.[^/.]+$/, "").trim();
  if (!baseName) {
    return null;
  }

  const matched = baseName.match(LESSON_AUDIO_FILENAME_PATTERN);
  if (!matched) {
    return null;
  }

  const lessonOrder = Number(matched[1]);
  if (!Number.isFinite(lessonOrder) || lessonOrder < 1) {
    return null;
  }

  return lessonOrder;
}

async function mapWithConcurrency<TInput, TResult>(
  items: TInput[],
  concurrency: number,
  worker: (item: TInput, index: number) => Promise<TResult>,
): Promise<TResult[]> {
  if (items.length === 0) {
    return [];
  }

  const maxConcurrency = Math.max(1, Math.floor(concurrency));
  const results = new Array<TResult>(items.length);
  let cursor = 0;

  const runWorker = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;

      results[index] = await worker(items[index] as TInput, index);
    }
  };

  const poolSize = Math.min(maxConcurrency, items.length);
  const workers = Array.from({ length: poolSize }, () => runWorker());
  await Promise.all(workers);

  return results;
}

export function LessonsAudioManager({ accessToken }: LessonsAudioManagerProps) {
  const queryClient = useQueryClient();

  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);

  const [pendingUploads, setPendingUploads] = useState<PendingAudioUpload[]>(
    [],
  );
  const [uploadTaskById, setUploadTaskById] = useState<
    Record<string, UploadTaskState>
  >({});
  const [uploadProgress, setUploadProgress] =
    useState<UploadProgressState | null>(null);
  const [uploadedDrafts, setUploadedDrafts] = useState<
    UploadedLessonAudioDraft[]
  >([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingAssignments, setIsSavingAssignments] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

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
      limit: 500,
    },
    {
      enabled: Boolean(scopeCourseId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const courses = (coursesQuery.data ?? []) as ICourse[];
  const lessons = scopeCourseId ? (lessonsQuery.data ?? []) : [];

  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);
  const lessonOptions = useMemo(() => toLessonOptions(lessons), [lessons]);

  const lessonsByOrder = useMemo(() => {
    return new Map(lessons.map((lesson) => [lesson.order, lesson]));
  }, [lessons]);

  const existingAudioByLessonId = useMemo(() => {
    return new Map(
      lessons.map((lesson) => [
        lesson._id,
        lesson.listeningAudioUrl?.trim() ?? "",
      ]),
    );
  }, [lessons]);

  const selectedCourse = findCourseById(courses, scopeCourseId);

  const canManageAudio = Boolean(selectedCourse);
  const isScopeLoading = coursesQuery.isLoading;
  const isLessonsLoading = Boolean(scopeCourseId) && lessonsQuery.isLoading;
  const assignmentSelectClass =
    "h-10 w-full rounded-md border border-border/60 bg-white/85 px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10";
  const failedPendingUploads = useMemo(
    () =>
      pendingUploads.filter(
        (pending) => uploadTaskById[pending.id]?.status === "failed",
      ),
    [pendingUploads, uploadTaskById],
  );

  useEffect(() => {
    setPendingUploads([]);
    setUploadTaskById({});
    setUploadProgress(null);
    setUploadedDrafts([]);
    setStatusMessage("");
  }, [scopeCourseId]);

  const removePendingUpload = (uploadId: string) => {
    setPendingUploads((current) =>
      current.filter((item) => item.id !== uploadId),
    );
    setUploadTaskById((current) => {
      const next = { ...current };
      delete next[uploadId];
      return next;
    });
  };

  const handleQueueFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (selectedFiles.length === 0) {
      return;
    }

    const accepted = selectedFiles.filter((file) => isAudioFile(file));
    const rejectedCount = selectedFiles.length - accepted.length;

    if (accepted.length > 0) {
      const nextUploads = accepted.map((file) => ({
        id: createUploadId(),
        file,
      }));

      setPendingUploads((current) => [...current, ...nextUploads]);
      setUploadTaskById((current) => {
        const next = { ...current };

        for (const upload of nextUploads) {
          next[upload.id] = {
            status: "queued",
            attempts: 0,
            error: "",
          };
        }

        return next;
      });
      setStatusMessage(`${accepted.length} audio file(s) queued for upload.`);
    }

    if (rejectedCount > 0) {
      toast.error("Some files were skipped", {
        description: `${rejectedCount} selected file(s) are not recognized as audio.`,
      });
    }
  };

  const autoAssignUploadedDrafts = (
    drafts: UploadedLessonAudioDraft[],
    existingDrafts: UploadedLessonAudioDraft[],
  ) => {
    const usedLessonIds = new Set(
      existingDrafts
        .map((draft) => draft.lessonId)
        .filter((lessonId) => Boolean(lessonId)),
    );

    return drafts.map((draft) => {
      const lessonOrder = parseLessonOrderFromFileName(draft.fileName);
      if (!lessonOrder) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote:
            "Could not parse filename. Expected format like 01.mp3.",
          detectedLessonOrder: null,
          hasExistingAudio: false,
        };
      }

      const matchedLesson = lessonsByOrder.get(lessonOrder);
      if (!matchedLesson) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote: `Lesson L${lessonOrder} does not exist in selected course.`,
          detectedLessonOrder: lessonOrder,
          hasExistingAudio: false,
        };
      }

      const existingAudioUrl =
        existingAudioByLessonId.get(matchedLesson._id)?.trim() ?? "";

      if (existingAudioUrl) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote:
            "Lesson already has listening audio. Use Update Lesson to replace.",
          detectedLessonOrder: lessonOrder,
          hasExistingAudio: true,
        };
      }

      if (usedLessonIds.has(matchedLesson._id)) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote: `Lesson L${lessonOrder} already assigned by another uploaded file.`,
          detectedLessonOrder: lessonOrder,
          hasExistingAudio: false,
        };
      }

      usedLessonIds.add(matchedLesson._id);

      return {
        ...draft,
        lessonId: matchedLesson._id,
        autoAssigned: true,
        autoAssignNote: `Auto-assigned to lesson L${lessonOrder}.`,
        detectedLessonOrder: lessonOrder,
        hasExistingAudio: false,
      };
    });
  };

  const uploadQueuedFiles = async (targetUploadIds?: string[]) => {
    if (!canManageAudio) {
      const message = "Select course before uploading audio.";
      setStatusMessage(message);
      toast.error("Scope required", { description: message });
      return;
    }

    const targetIds = targetUploadIds ? new Set(targetUploadIds) : null;
    const uploadsToProcess = pendingUploads.filter((pending) =>
      targetIds ? targetIds.has(pending.id) : true,
    );

    if (uploadsToProcess.length === 0) {
      const message = targetUploadIds
        ? "No failed uploads available for retry."
        : "Add at least one audio file to upload.";
      setStatusMessage(message);
      toast.error("No files queued", { description: message });
      return;
    }

    try {
      setIsUploading(true);
      setUploadProgress({
        total: uploadsToProcess.length,
        completed: 0,
        succeeded: 0,
        failed: 0,
      });

      const uploadResults = await mapWithConcurrency(
        uploadsToProcess,
        AUDIO_UPLOAD_CONCURRENCY,
        async (pending) => {
          setUploadTaskById((current) => {
            const currentTask = current[pending.id];

            return {
              ...current,
              [pending.id]: {
                status: "checking",
                attempts: (currentTask?.attempts ?? 0) + 1,
                error: "",
              },
            };
          });

          let uploadSucceeded = false;

          try {
            let existingUploadedAudio = null;

            try {
              existingUploadedAudio = await findUploadedAudio(
                {
                  fileName: pending.file.name,
                  source: LESSON_AUDIO_UPLOAD_SOURCE,
                  purpose: LESSON_AUDIO_UPLOAD_PURPOSE,
                },
                accessToken,
              );
            } catch {
              // Lookup is best-effort. If lookup fails, continue with fresh upload.
            }

            if (existingUploadedAudio?.url) {
              uploadSucceeded = true;

              return {
                pending,
                ok: true as const,
                response: existingUploadedAudio,
                reusedExistingUpload: true,
              };
            }

            setUploadTaskById((current) => {
              const currentTask = current[pending.id];

              return {
                ...current,
                [pending.id]: {
                  status: "uploading",
                  attempts: currentTask?.attempts ?? 1,
                  error: "",
                },
              };
            });

            const response = await uploadMedia(pending.file, accessToken, {
              mediaType: "audio",
              source: LESSON_AUDIO_UPLOAD_SOURCE,
              purpose: LESSON_AUDIO_UPLOAD_PURPOSE,
            });

            uploadSucceeded = true;

            return {
              pending,
              ok: true as const,
              response,
              reusedExistingUpload: false,
            };
          } catch (error) {
            const message = toErrorMessage(error);

            setUploadTaskById((current) => {
              const currentTask = current[pending.id];

              return {
                ...current,
                [pending.id]: {
                  status: "failed",
                  attempts: currentTask?.attempts ?? 1,
                  error: message,
                },
              };
            });

            return {
              pending,
              ok: false as const,
              error: message,
            };
          } finally {
            setUploadProgress((current) => {
              if (!current) {
                return current;
              }

              return {
                ...current,
                completed: current.completed + 1,
                succeeded: current.succeeded + (uploadSucceeded ? 1 : 0),
                failed: current.failed + (uploadSucceeded ? 0 : 1),
              };
            });
          }
        },
      );

      const uploadedBatchBase: UploadedLessonAudioDraft[] = [];
      const succeededIds = new Set<string>();
      const failedFiles: string[] = [];
      let reusedExistingCount = 0;

      for (const result of uploadResults) {
        if (result.ok) {
          if (result.reusedExistingUpload) {
            reusedExistingCount += 1;
          }

          uploadedBatchBase.push({
            id: result.pending.id,
            fileName: result.pending.file.name,
            size: result.pending.file.size,
            url: result.response.url,
            lessonId: "",
            detectedLessonOrder: null,
            autoAssigned: false,
            autoAssignNote: "",
            hasExistingAudio: false,
          });
          succeededIds.add(result.pending.id);
        } else {
          failedFiles.push(`${result.pending.file.name}: ${result.error}`);
        }
      }

      if (uploadedBatchBase.length > 0) {
        const autoAssignedBatch = autoAssignUploadedDrafts(
          uploadedBatchBase,
          uploadedDrafts,
        );
        const autoAssignedCount = autoAssignedBatch.filter(
          (draft) => draft.autoAssigned,
        ).length;

        setUploadedDrafts((current) => [...current, ...autoAssignedBatch]);
        setPendingUploads((current) =>
          current.filter((item) => !succeededIds.has(item.id)),
        );
        setUploadTaskById((current) => {
          const next = { ...current };

          for (const succeededId of succeededIds) {
            delete next[succeededId];
          }

          return next;
        });
        toast.success("Audio uploaded", {
          description:
            reusedExistingCount > 0
              ? `${uploadedBatchBase.length} file(s) ready. ${reusedExistingCount} reused from Cloudinary and ${uploadedBatchBase.length - reusedExistingCount} newly uploaded. ${autoAssignedCount} file(s) auto-assigned from filename.`
              : `${uploadedBatchBase.length} file(s) uploaded. ${autoAssignedCount} file(s) auto-assigned from filename.`,
        });

        setStatusMessage(
          reusedExistingCount > 0
            ? `${uploadedBatchBase.length} audio file(s) ready (${reusedExistingCount} reused from Cloudinary). ${autoAssignedCount} auto-assigned. Review mapping and save assignments.`
            : `${uploadedBatchBase.length} audio file(s) uploaded. ${autoAssignedCount} auto-assigned. Review mapping and save assignments.`,
        );
      }

      if (failedFiles.length > 0) {
        const message =
          failedFiles.length === 1
            ? (failedFiles[0] ?? "Audio upload failed.")
            : `${failedFiles.length} audio upload(s) failed. Retry remaining files.`;
        setStatusMessage(message);
        toast.error("Upload completed with errors", {
          description: message,
        });
      }
    } finally {
      setIsUploading(false);
    }
  };

  const saveAssignments = async () => {
    if (!canManageAudio) {
      const message = "Select course before saving assignments.";
      setStatusMessage(message);
      toast.error("Scope required", { description: message });
      return;
    }

    if (uploadedDrafts.length === 0) {
      const message = "Upload at least one audio file before saving.";
      setStatusMessage(message);
      toast.error("No uploaded audio", { description: message });
      return;
    }

    const unassigned = uploadedDrafts.filter((draft) => !draft.lessonId);
    if (unassigned.length > 0) {
      const message =
        "Select one lesson entry for every uploaded audio file before saving.";
      setStatusMessage(message);
      toast.error("Lesson assignment required", {
        description: message,
      });
      return;
    }

    const seenLessons = new Set<string>();
    const duplicateLesson = uploadedDrafts.find((draft) => {
      if (seenLessons.has(draft.lessonId)) {
        return true;
      }
      seenLessons.add(draft.lessonId);
      return false;
    });

    if (duplicateLesson) {
      const message =
        "Each lesson can only receive one uploaded audio file per save. Remove duplicate mapping and try again.";
      setStatusMessage(message);
      toast.error("Duplicate lesson assignment", {
        description: message,
      });
      return;
    }

    const blockedByExisting = uploadedDrafts.filter((draft) => {
      const existingAudio = existingAudioByLessonId.get(draft.lessonId)?.trim();
      return Boolean(existingAudio);
    });

    if (blockedByExisting.length > 0) {
      const blockedDraftIds = new Set(
        blockedByExisting.map((draft) => draft.id),
      );

      setUploadedDrafts((current) =>
        current.map((draft) =>
          blockedDraftIds.has(draft.id)
            ? {
                ...draft,
                hasExistingAudio: true,
                autoAssigned: false,
                autoAssignNote:
                  "Lesson already has listening audio. Use Update Lesson to replace.",
              }
            : draft,
        ),
      );

      const message =
        "Some mapped lessons already have listening audio. Replace those from Lesson Update, then retry save.";
      setStatusMessage(message);
      toast.error("Existing lesson audio found", {
        description: message,
      });
      return;
    }

    try {
      setIsSavingAssignments(true);

      const saveResults = await mapWithConcurrency(
        uploadedDrafts,
        AUDIO_SAVE_CONCURRENCY,
        async (draft): Promise<SaveDraftResult> => {
          try {
            await updateLesson(
              draft.lessonId,
              {
                listeningAudioUrl: draft.url,
              },
              accessToken,
            );

            return {
              draft,
              ok: true,
            };
          } catch (error) {
            return {
              draft,
              ok: false,
              error: toErrorMessage(error),
            };
          }
        },
      );

      const failedResults = saveResults.filter(
        (result): result is Extract<SaveDraftResult, { ok: false }> =>
          !result.ok,
      );

      await queryClient.invalidateQueries({
        queryKey: ["admin", "lessons"],
      });

      if (failedResults.length === 0) {
        setUploadedDrafts([]);
        setStatusMessage(
          `Saved listening audio for ${seenLessons.size} lesson item(s).`,
        );
        toast.success("Lesson audio saved", {
          description: `Saved listening audio for ${seenLessons.size} lesson item(s).`,
        });
        return;
      }

      const failedDrafts = failedResults.map((result) => result.draft);
      const failedMessages = failedResults.map((result) => result.error);
      const savedCount = uploadedDrafts.length - failedDrafts.length;

      setUploadedDrafts(failedDrafts);
      setStatusMessage(
        `${savedCount} assignment(s) saved. ${failedDrafts.length} failed and kept for retry.`,
      );
      toast.error("Save completed with partial failures", {
        description:
          failedMessages[0] ??
          `${failedDrafts.length} assignment(s) failed to save.`,
      });
    } finally {
      setIsSavingAssignments(false);
    }
  };

  return (
    <PageScaffold
      title="Lesson Listening Audio Assignment"
      description="Upload lesson listening audio in bulk, auto-map by filename pattern (01.mp3), review, then save lesson listening URLs."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="admin-pill">{lessons.length} lessons loaded</span>
          <Link to="/lessons" className="admin-button h-8 px-3">
            Back To Lessons Manage / Update
          </Link>
        </div>
      }
    >
      <AdminCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-foreground">
            Course Scope Selection
          </h3>
          <span className="admin-pill">Auto filename mapping enabled</span>
        </div>

        <p className="text-sm text-muted-foreground">
          Filename pattern:{" "}
          <span className="font-medium text-foreground">01.mp3</span>. Number =
          lesson order in selected course.
        </p>
        <p className="text-xs text-muted-foreground">
          Lessons with existing listening audio are skipped to prevent duplicate
          assignment. Replace those from Lesson Update.
        </p>

        {isScopeLoading ? (
          <ContentLoadingSkeleton rows={1} compact />
        ) : (
          <label className="block">
            <span className="mb-1 inline-block text-xs font-semibold text-muted-foreground">
              Course
            </span>
            <select
              value={scopeCourseId}
              onChange={(event) => {
                setScopeCourseId(event.target.value);
                setStatusMessage("");
              }}
              className={assignmentSelectClass}
            >
              <option value="">Select course</option>
              {courseOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {!scopeCourseId ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Select course first.
          </p>
        ) : null}
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Step 1: Upload Audio Files
            </h3>
            <p className="text-sm text-muted-foreground">
              Upload multiple files. The system auto-detects lesson order from
              filename and pre-fills mapping for manual verification.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="admin-pill">{pendingUploads.length} queued</span>
            {uploadProgress ? (
              <span className="admin-pill">
                {uploadProgress.completed}/{uploadProgress.total} processed
              </span>
            ) : null}
          </div>
        </div>

        {!canManageAudio ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Select course first.
          </p>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-end">
          <label className="block">
            <span className="mb-1 inline-block text-xs font-semibold text-muted-foreground">
              Audio Files
            </span>
            <input
              type="file"
              multiple
              accept="audio/*"
              className={assignmentSelectClass}
              onChange={handleQueueFiles}
              disabled={!canManageAudio || isUploading || isSavingAssignments}
            />
          </label>
          <button
            type="button"
            className="admin-button admin-button-primary h-10 px-4"
            onClick={() => {
              void uploadQueuedFiles();
            }}
            disabled={
              !canManageAudio ||
              isUploading ||
              isSavingAssignments ||
              pendingUploads.length === 0
            }
          >
            {isUploading ? "Uploading..." : "Upload Queued"}
          </button>
          <button
            type="button"
            className="admin-button h-10 px-4"
            onClick={() => {
              void uploadQueuedFiles(
                failedPendingUploads.map((pending) => pending.id),
              );
            }}
            disabled={
              isUploading ||
              isSavingAssignments ||
              failedPendingUploads.length === 0
            }
          >
            Retry Failed
          </button>
          <button
            type="button"
            className="admin-button h-10 px-4"
            onClick={() => {
              setPendingUploads([]);
              setUploadTaskById({});
              setUploadProgress(null);
            }}
            disabled={isUploading || pendingUploads.length === 0}
          >
            Clear Queue
          </button>
        </div>

        {pendingUploads.length > 0 ? (
          <div className="space-y-2 rounded-md border border-border/60 bg-muted/20 p-3">
            {pendingUploads.map((pending) => {
              const task = uploadTaskById[pending.id];
              const taskStatus = task?.status ?? "queued";
              const statusClass =
                taskStatus === "uploading" || taskStatus === "checking"
                  ? "text-primary"
                  : taskStatus === "failed"
                    ? "text-destructive"
                    : "text-muted-foreground";
              const statusText =
                taskStatus === "checking"
                  ? "Checking Cloudinary"
                  : taskStatus === "uploading"
                    ? "Uploading"
                    : taskStatus === "failed"
                      ? "Failed"
                      : "Queued";

              return (
                <div
                  key={pending.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/50 bg-card/80 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {pending.file.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(pending.file.size)}
                    </p>
                    <p className={["text-xs", statusClass].join(" ")}>
                      {statusText}
                      {task?.attempts ? ` • attempt ${task.attempts}` : ""}
                    </p>
                    {task?.error ? (
                      <p className="text-xs text-destructive">{task.error}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {taskStatus === "failed" ? (
                      <button
                        type="button"
                        className="admin-button h-8 px-3"
                        onClick={() => {
                          void uploadQueuedFiles([pending.id]);
                        }}
                        disabled={isUploading || isSavingAssignments}
                      >
                        Retry
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="admin-button h-8 px-3"
                      onClick={() => {
                        removePendingUpload(pending.id);
                      }}
                      disabled={isUploading}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Step 2: Map Audio To Lessons
            </h3>
            <p className="text-sm text-muted-foreground">
              Review auto-detected mappings, adjust if needed, then save in
              batch.
            </p>
          </div>
          <span className="admin-pill">{uploadedDrafts.length} uploaded</span>
        </div>

        {isLessonsLoading ? (
          <ContentLoadingSkeleton rows={3} compact />
        ) : lessons.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            No lessons found for selected course.
          </p>
        ) : uploadedDrafts.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            Upload audio files first. Uploaded files will appear here for
            mapping.
          </p>
        ) : (
          <div className="space-y-3">
            {uploadedDrafts.map((draft, index) => (
              <div
                key={draft.id}
                className="rounded-md border border-border/50 bg-card/80 p-3"
              >
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Upload #{index + 1}
                    </p>
                    <p className="text-sm font-medium text-foreground">
                      {draft.fileName}
                    </p>
                    {draft.detectedLessonOrder !== null ? (
                      <p className="text-xs text-muted-foreground">
                        Detected lesson L{draft.detectedLessonOrder}
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(draft.size)}
                    </p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      {draft.url}
                    </p>
                    {draft.autoAssignNote ? (
                      <p
                        className={[
                          "mt-1 text-xs",
                          draft.autoAssigned
                            ? "text-emerald-600"
                            : draft.hasExistingAudio
                              ? "text-destructive"
                              : "text-amber-600",
                        ].join(" ")}
                      >
                        {draft.autoAssignNote}
                      </p>
                    ) : null}
                  </div>

                  <label className="block">
                    <span className="mb-1 inline-block text-xs font-semibold text-muted-foreground">
                      Lesson Entry
                    </span>
                    <select
                      className={assignmentSelectClass}
                      value={draft.lessonId}
                      onChange={(event) => {
                        const nextLessonId = event.target.value;
                        const nextExistingAudio =
                          existingAudioByLessonId.get(nextLessonId)?.trim() ??
                          "";

                        setUploadedDrafts((current) =>
                          current.map((item) =>
                            item.id === draft.id
                              ? {
                                  ...item,
                                  lessonId: nextLessonId,
                                  hasExistingAudio: Boolean(nextExistingAudio),
                                  autoAssigned: false,
                                  autoAssignNote: nextLessonId
                                    ? nextExistingAudio
                                      ? "Lesson already has listening audio. Use Update Lesson to replace."
                                      : "Manually selected lesson."
                                    : "Assignment cleared.",
                                }
                              : item,
                          ),
                        );
                      }}
                      disabled={isSavingAssignments}
                    >
                      <option value="">Select lesson</option>
                      {lessonOptions.map((option) => {
                        const existingAudio =
                          existingAudioByLessonId.get(option.value)?.trim() ??
                          "";

                        return (
                          <option
                            key={option.value}
                            value={option.value}
                            disabled={Boolean(existingAudio)}
                          >
                            {existingAudio
                              ? `${option.label} (audio exists)`
                              : option.label}
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  <button
                    type="button"
                    className="admin-button h-10 px-4"
                    onClick={() => {
                      setUploadedDrafts((current) =>
                        current.filter((item) => item.id !== draft.id),
                      );
                    }}
                    disabled={isSavingAssignments}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="admin-button admin-button-primary"
            onClick={() => {
              void saveAssignments();
            }}
            disabled={
              isUploading ||
              isSavingAssignments ||
              isLessonsLoading ||
              uploadedDrafts.length === 0
            }
          >
            {isSavingAssignments
              ? "Saving..."
              : "Save Lesson Audio Assignments"}
          </button>
          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setUploadedDrafts([]);
            }}
            disabled={isSavingAssignments || uploadedDrafts.length === 0}
          >
            Clear Uploaded Drafts
          </button>
        </div>
      </AdminCard>

      <AdminCard className="space-y-3">
        <h3 className="text-lg font-bold text-foreground">
          Current Lesson Listening Audio
        </h3>
        {isLessonsLoading ? (
          <ContentLoadingSkeleton rows={3} compact />
        ) : lessons.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            Select course to preview existing lesson listening audio URLs.
          </p>
        ) : (
          <div className="space-y-2">
            {lessons.map((lesson) => {
              const currentAudio = lesson.listeningAudioUrl?.trim() ?? "";

              return (
                <div
                  key={lesson._id}
                  className="rounded-md border border-border/50 bg-card/80 px-3 py-2"
                >
                  <p className="text-sm font-medium text-foreground">
                    L{lesson.order} {lesson.titleEn}
                  </p>
                  <p
                    className={[
                      "break-all text-xs",
                      currentAudio ? "text-muted-foreground" : "text-amber-600",
                    ].join(" ")}
                  >
                    {currentAudio || "No listening audio assigned"}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </AdminCard>

      {statusMessage ? (
        <p className={getStatusBannerClass(statusMessage)}>{statusMessage}</p>
      ) : null}
    </PageScaffold>
  );
}
