import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  updateAdminContent,
  uploadMedia,
  useAdminListQuery,
  useCoursesQuery,
} from "@repo/queries";
import type { ICourse, ILesson, IReading } from "@repo/types";
import { Link } from "react-router";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import { ScopeSelectorCard } from "@/features/content/shared/ScopeSelectorCard";
import {
  findCourseById,
  findLessonById,
  formatFileSize,
  getStatusBannerClass,
  toCourseOptions,
  toErrorMessage,
  toLessonOptions,
  toReadingOptions,
} from "@/features/content/shared/helpers";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";

type ReadingsAudioManagerProps = {
  accessToken: string;
};

type PendingAudioUpload = {
  id: string;
  file: File;
};

type UploadedAudioDraft = {
  id: string;
  fileName: string;
  size: number;
  url: string;
  readingId: string;
};

const AUDIO_EXTENSION_PATTERN = /\.(mp3|m4a|wav|aac|ogg|webm|flac)$/i;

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

export function ReadingsAudioManager({
  accessToken,
}: ReadingsAudioManagerProps) {
  const queryClient = useQueryClient();

  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const scopeLessonId = useCurriculumScopeStore((state) => state.lessonId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const setScopeLessonId = useCurriculumScopeStore((state) => state.setLesson);
  const applyScope = useCurriculumScopeStore((state) => state.applyScope);

  const [pendingUploads, setPendingUploads] = useState<PendingAudioUpload[]>(
    [],
  );
  const [uploadedDrafts, setUploadedDrafts] = useState<UploadedAudioDraft[]>(
    [],
  );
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

  const courses = (coursesQuery.data ?? []) as ICourse[];
  const lessons = scopeCourseId ? (lessonsQuery.data ?? []) : [];
  const readings = scopeLessonId ? (readingsQuery.data ?? []) : [];

  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);
  const lessonOptions = useMemo(() => toLessonOptions(lessons), [lessons]);
  const readingOptions = useMemo(() => toReadingOptions(readings), [readings]);

  const selectedCourse = findCourseById(courses, scopeCourseId);
  const selectedLesson = findLessonById(lessons, scopeLessonId);

  const canManageAudio = Boolean(selectedCourse && selectedLesson);
  const isScopeLoading =
    coursesQuery.isLoading ||
    (Boolean(scopeCourseId) && lessonsQuery.isLoading);
  const isReadingsLoading = readingsQuery.isLoading;
  const assignmentSelectClass =
    "h-10 w-full rounded-md border border-border/60 bg-white/85 px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10";

  useEffect(() => {
    setPendingUploads([]);
    setUploadedDrafts([]);
    setStatusMessage("");
  }, [scopeCourseId, scopeLessonId]);

  const handleQueueFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (selectedFiles.length === 0) {
      return;
    }

    const accepted = selectedFiles.filter((file) => isAudioFile(file));
    const rejectedCount = selectedFiles.length - accepted.length;

    if (accepted.length > 0) {
      setPendingUploads((current) => [
        ...current,
        ...accepted.map((file) => ({ id: createUploadId(), file })),
      ]);
      setStatusMessage(`${accepted.length} audio file(s) queued for upload.`);
    }

    if (rejectedCount > 0) {
      toast.error("Some files were skipped", {
        description: `${rejectedCount} selected file(s) are not recognized as audio.`,
      });
    }
  };

  const uploadQueuedFiles = async () => {
    if (!canManageAudio) {
      const message = "Select course and lesson before uploading audio.";
      setStatusMessage(message);
      toast.error("Scope required", { description: message });
      return;
    }

    if (pendingUploads.length === 0) {
      const message = "Add at least one audio file to upload.";
      setStatusMessage(message);
      toast.error("No files queued", { description: message });
      return;
    }

    try {
      setIsUploading(true);

      const uploadedBatch: UploadedAudioDraft[] = [];
      const succeededIds = new Set<string>();
      const failedFiles: string[] = [];

      for (const pending of pendingUploads) {
        try {
          const response = await uploadMedia(pending.file, accessToken, {
            mediaType: "audio",
            source: "admin-panel",
            purpose: "readings-bulk-audio",
          });

          uploadedBatch.push({
            id: pending.id,
            fileName: pending.file.name,
            size: pending.file.size,
            url: response.url,
            readingId: "",
          });
          succeededIds.add(pending.id);
        } catch (error) {
          failedFiles.push(`${pending.file.name}: ${toErrorMessage(error)}`);
        }
      }

      if (uploadedBatch.length > 0) {
        setUploadedDrafts((current) => [...current, ...uploadedBatch]);
        setPendingUploads((current) =>
          current.filter((item) => !succeededIds.has(item.id)),
        );
        toast.success("Audio uploaded", {
          description: `${uploadedBatch.length} file(s) uploaded. Assign each file to a reading and save.`,
        });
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
      } else if (uploadedBatch.length > 0) {
        setStatusMessage(
          `${uploadedBatch.length} audio file(s) uploaded. Assign reading entries and save.`,
        );
      }
    } finally {
      setIsUploading(false);
    }
  };

  const saveAssignments = async () => {
    if (!canManageAudio) {
      const message = "Select course and lesson before saving assignments.";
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

    const unassigned = uploadedDrafts.filter((draft) => !draft.readingId);
    if (unassigned.length > 0) {
      const message =
        "Select one reading entry for every uploaded audio file before saving.";
      setStatusMessage(message);
      toast.error("Reading assignment required", {
        description: message,
      });
      return;
    }

    const seenReadings = new Set<string>();
    const duplicateReading = uploadedDrafts.find((draft) => {
      if (seenReadings.has(draft.readingId)) {
        return true;
      }
      seenReadings.add(draft.readingId);
      return false;
    });

    if (duplicateReading) {
      const message =
        "Each reading can only receive one uploaded audio file per save. Remove duplicate mapping and try again.";
      setStatusMessage(message);
      toast.error("Duplicate reading assignment", {
        description: message,
      });
      return;
    }

    try {
      setIsSavingAssignments(true);

      for (const draft of uploadedDrafts) {
        await updateAdminContent(
          "reading",
          draft.readingId,
          {
            listeningUrl: draft.url,
          },
          accessToken,
        );
      }

      await queryClient.invalidateQueries({
        queryKey: ["admin", "readings"],
      });

      setUploadedDrafts([]);
      setStatusMessage(
        `Saved listening audio for ${seenReadings.size} reading item(s).`,
      );
      toast.success("Reading audio saved", {
        description: `Saved listening audio for ${seenReadings.size} reading item(s).`,
      });
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      toast.error("Save failed", {
        description: message,
      });
    } finally {
      setIsSavingAssignments(false);
    }
  };

  return (
    <PageScaffold
      title="Reading Audio Assignment"
      description="Select course and lesson, upload multiple audio files, map each file to a reading, then save listening audio URLs in bulk."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="admin-pill">{readings.length} readings loaded</span>
          <Link to="/readings?mode=manage" className="admin-button h-8 px-3">
            Back To Readings Manage / Update
          </Link>
        </div>
      }
    >
      {isScopeLoading ? (
        <AdminCard className="space-y-3">
          <ContentLoadingSkeleton rows={2} compact />
        </AdminCard>
      ) : (
        <ScopeSelectorCard
          title="Scope Selection"
          description="Choose the exact course and lesson before uploading and assigning reading audio."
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
            setStatusMessage("");
          }}
        />
      )}

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Step 1: Upload Audio Files
            </h3>
            <p className="text-sm text-muted-foreground">
              Upload multiple files, then map each uploaded URL to one reading.
            </p>
          </div>
          <span className="admin-pill">{pendingUploads.length} queued</span>
        </div>

        {!canManageAudio ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Select course and lesson first.
          </p>
        ) : null}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-end">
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
              setPendingUploads([]);
            }}
            disabled={isUploading || pendingUploads.length === 0}
          >
            Clear Queue
          </button>
        </div>

        {pendingUploads.length > 0 ? (
          <div className="space-y-2 rounded-md border border-border/60 bg-muted/20 p-3">
            {pendingUploads.map((pending) => (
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
                </div>
                <button
                  type="button"
                  className="admin-button h-8 px-3"
                  onClick={() => {
                    setPendingUploads((current) =>
                      current.filter((item) => item.id !== pending.id),
                    );
                  }}
                  disabled={isUploading}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Step 2: Map Audio To Reading Entries
            </h3>
            <p className="text-sm text-muted-foreground">
              Pick one reading for each uploaded audio URL, then save in batch.
            </p>
          </div>
          <span className="admin-pill">{uploadedDrafts.length} uploaded</span>
        </div>

        {isReadingsLoading ? (
          <ContentLoadingSkeleton rows={3} compact />
        ) : readings.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            No readings found in the selected lesson.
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
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(draft.size)}
                    </p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      {draft.url}
                    </p>
                  </div>

                  <label className="block">
                    <span className="mb-1 inline-block text-xs font-semibold text-muted-foreground">
                      Reading Entry
                    </span>
                    <select
                      className={assignmentSelectClass}
                      value={draft.readingId}
                      onChange={(event) => {
                        const nextReadingId = event.target.value;
                        setUploadedDrafts((current) =>
                          current.map((item) =>
                            item.id === draft.id
                              ? { ...item, readingId: nextReadingId }
                              : item,
                          ),
                        );
                      }}
                      disabled={isSavingAssignments}
                    >
                      <option value="">Select reading</option>
                      {readingOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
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
              isReadingsLoading ||
              uploadedDrafts.length === 0
            }
          >
            {isSavingAssignments
              ? "Saving..."
              : "Save Reading Audio Assignments"}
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
          Current Reading Audio
        </h3>
        {isReadingsLoading ? (
          <ContentLoadingSkeleton rows={3} compact />
        ) : readings.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            Select a lesson with reading entries to preview existing audio URLs.
          </p>
        ) : (
          <div className="space-y-2">
            {readings.map((reading) => (
              <div
                key={reading._id}
                className="rounded-md border border-border/50 bg-card/80 px-3 py-2"
              >
                <p className="text-sm font-medium text-foreground">
                  #{reading.order} {reading.titleEn || reading.titleZh}
                </p>
                <p className="break-all text-xs text-muted-foreground">
                  {reading.listeningUrl?.trim() ||
                    "No listening audio assigned"}
                </p>
              </div>
            ))}
          </div>
        )}
      </AdminCard>

      {statusMessage ? (
        <p className={getStatusBannerClass(statusMessage)}>{statusMessage}</p>
      ) : null}
    </PageScaffold>
  );
}
