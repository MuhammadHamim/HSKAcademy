import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import {
  findUploadedAdminAudioData,
  uploadAdminMediaData,
} from "@/features/content/services/admin-media-data.service";
import {
  useAdminCoursesFirestoreQuery,
  useAdminLessonsFirestoreQuery,
  useAdminReadingsFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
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
  resolveLinkedId,
  toCourseOptions,
  toErrorMessage,
  toLessonOptions,
  toReadingOptions,
} from "@/features/content/shared/helpers";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import { createProgressToast } from "@/lib/toast-feedback";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";
import { updateAdminReadingData } from "@/features/readings/services/admin-reading-data.service";

type ReadingsAudioManagerProps = {
  accessToken: string;
};

type AssignmentMode = "lesson" | "course";

type PendingAudioUpload = {
  id: string;
  file: File;
};

type UploadedAudioDraft = {
  id: string;
  fileName: string;
  size: number;
  url: string;
  publicId: string;
  uploadScopeKey: string;
  readingId: string;
  detectedLessonOrder: number | null;
  detectedReadingOrder: number | null;
  autoAssigned: boolean;
  autoAssignNote: string;
};

type ParsedAudioFileName = {
  lessonOrder: number;
  readingOrder: number;
};

type SaveDraftResult =
  | {
      draft: UploadedAudioDraft;
      ok: true;
    }
  | {
      draft: UploadedAudioDraft;
      ok: false;
      error: string;
    };

const AUDIO_EXTENSION_PATTERN = /\.(mp3|m4a|wav|aac|ogg|webm|flac)$/i;
const LESSON_READING_AUDIO_PATTERN = /^(\d{2})[-_ ]?(\d{1,2})(?:[^0-9].*)?$/;
const AUDIO_UPLOAD_CONCURRENCY = 3;
const AUDIO_SAVE_CONCURRENCY = 4;
const READING_AUDIO_UPLOAD_SOURCE = "admin-panel";
const READING_AUDIO_UPLOAD_PURPOSE = "readings-bulk-audio";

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

function parseLessonReadingFromFileName(
  fileName: string,
): ParsedAudioFileName | null {
  const baseName = fileName.replace(/\.[^/.]+$/, "").trim();
  if (!baseName) {
    return null;
  }

  const matched = baseName.match(LESSON_READING_AUDIO_PATTERN);
  if (!matched) {
    return null;
  }

  const lessonOrder = Number(matched[1]);
  const readingOrder = Number(matched[2]);

  if (!Number.isFinite(lessonOrder) || !Number.isFinite(readingOrder)) {
    return null;
  }

  return {
    lessonOrder,
    readingOrder,
  };
}

function padOrderForScope(order: number): string {
  return String(order).padStart(2, "0");
}

function buildReadingAudioScopeKey(params: {
  courseId: string;
  lessonOrder: number | null;
  readingOrder: number | null;
}): string {
  const normalizedCourseId = params.courseId.trim().toLowerCase();
  if (!normalizedCourseId) {
    return "";
  }

  const scopeParts = [`c${normalizedCourseId}`];

  if (
    typeof params.lessonOrder === "number" &&
    Number.isFinite(params.lessonOrder) &&
    params.lessonOrder > 0
  ) {
    scopeParts.push(`l${padOrderForScope(params.lessonOrder)}`);
  }

  if (
    typeof params.readingOrder === "number" &&
    Number.isFinite(params.readingOrder) &&
    params.readingOrder > 0
  ) {
    scopeParts.push(`r${padOrderForScope(params.readingOrder)}`);
  }

  return scopeParts.join("-");
}

function resolveReadingAudioUploadScope(params: {
  fileName: string;
  courseId: string;
  assignmentMode: AssignmentMode;
  selectedLessonOrder?: number;
}): string {
  const parsed = parseLessonReadingFromFileName(params.fileName);

  const lessonOrder =
    parsed?.lessonOrder ??
    (params.assignmentMode === "lesson"
      ? (params.selectedLessonOrder ?? null)
      : null);
  const readingOrder = parsed?.readingOrder ?? null;

  return buildReadingAudioScopeKey({
    courseId: params.courseId,
    lessonOrder,
    readingOrder,
  });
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

export function ReadingsAudioManager({
  accessToken,
}: ReadingsAudioManagerProps) {
  const queryClient = useQueryClient();

  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const scopeLessonId = useCurriculumScopeStore((state) => state.lessonId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const setScopeLessonId = useCurriculumScopeStore((state) => state.setLesson);
  const applyScope = useCurriculumScopeStore((state) => state.applyScope);

  const [assignmentMode, setAssignmentMode] =
    useState<AssignmentMode>("lesson");
  const [pendingUploads, setPendingUploads] = useState<PendingAudioUpload[]>(
    [],
  );
  const [uploadedDrafts, setUploadedDrafts] = useState<UploadedAudioDraft[]>(
    [],
  );
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingAssignments, setIsSavingAssignments] = useState(false);
  const [, setStatusMessage] = useState("");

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
      limit: 5000,
    },
    {
      enabled: Boolean(scopeCourseId && assignmentMode === "course"),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const courses = (coursesQuery.data ?? []) as ICourse[];
  const lessons = scopeCourseId ? (lessonsQuery.data ?? []) : [];
  const lessonReadings = scopeLessonId ? (readingsQuery.data ?? []) : [];
  const courseReadings = scopeCourseId ? (courseReadingsQuery.data ?? []) : [];

  const readings =
    assignmentMode === "course" ? courseReadings : lessonReadings;

  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);
  const lessonOptions = useMemo(() => toLessonOptions(lessons), [lessons]);
  const readingOptions = useMemo(
    () => toReadingOptions(lessonReadings),
    [lessonReadings],
  );
  const lessonOrderById = useMemo(() => {
    return new Map(lessons.map((lesson) => [lesson._id, lesson.order]));
  }, [lessons]);
  const lessonsByOrder = useMemo(() => {
    return new Map(lessons.map((lesson) => [lesson.order, lesson]));
  }, [lessons]);
  const lessonReadingsByOrder = useMemo(() => {
    return new Map(lessonReadings.map((reading) => [reading.order, reading]));
  }, [lessonReadings]);
  const courseReadingsByLessonAndOrder = useMemo(() => {
    const mapped = new Map<string, IReading>();

    for (const reading of courseReadings) {
      const lessonId =
        resolveLinkedId(reading.lesson) || String(reading.lesson || "");
      const lessonOrder = lessonOrderById.get(lessonId);
      if (!lessonOrder) {
        continue;
      }

      mapped.set(`${lessonOrder}:${reading.order}`, reading);
    }

    return mapped;
  }, [courseReadings, lessonOrderById]);
  const courseReadingOptions = useMemo(() => {
    const sorted = [...courseReadings].sort((a, b) => {
      const lessonAId = resolveLinkedId(a.lesson) || String(a.lesson || "");
      const lessonBId = resolveLinkedId(b.lesson) || String(b.lesson || "");
      const lessonAOrder =
        lessonOrderById.get(lessonAId) ?? Number.MAX_SAFE_INTEGER;
      const lessonBOrder =
        lessonOrderById.get(lessonBId) ?? Number.MAX_SAFE_INTEGER;

      if (lessonAOrder !== lessonBOrder) {
        return lessonAOrder - lessonBOrder;
      }

      return a.order - b.order;
    });

    return sorted.map((reading) => {
      const lessonId =
        resolveLinkedId(reading.lesson) || String(reading.lesson || "");
      const lessonOrder = lessonOrderById.get(lessonId);

      return {
        value: reading._id,
        label: `L${lessonOrder ?? "?"} #${reading.order} | ${reading.titleEn || reading.titleZh}`,
      };
    });
  }, [courseReadings, lessonOrderById]);
  const activeReadingOptions =
    assignmentMode === "course" ? courseReadingOptions : readingOptions;
  const readingById = useMemo(() => {
    return new Map(readings.map((reading) => [reading._id, reading]));
  }, [readings]);

  const selectedCourse = findCourseById(courses, scopeCourseId);
  const selectedLesson = findLessonById(lessons, scopeLessonId);

  const canManageAudio =
    assignmentMode === "course"
      ? Boolean(selectedCourse)
      : Boolean(selectedCourse && selectedLesson);
  const isScopeLoading =
    coursesQuery.isLoading ||
    (Boolean(scopeCourseId) && lessonsQuery.isLoading);
  const isReadingsLoading =
    assignmentMode === "course"
      ? courseReadingsQuery.isLoading
      : readingsQuery.isLoading;
  const assignmentSelectClass =
    "h-10 w-full rounded-md border border-border/60 bg-background/85 px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10";

  useEffect(() => {
    setPendingUploads([]);
    setUploadedDrafts([]);
    setStatusMessage("");
  }, [assignmentMode, scopeCourseId, scopeLessonId]);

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
      toast.info("Audio files queued", {
        description: `${accepted.length} audio file(s) queued for upload.`,
      });
    }

    if (rejectedCount > 0) {
      toast.error("Some files were skipped", {
        description: `${rejectedCount} selected file(s) are not recognized as audio.`,
      });
    }
  };

  const autoAssignUploadedDrafts = (
    drafts: UploadedAudioDraft[],
    existingDrafts: UploadedAudioDraft[],
  ) => {
    const usedReadingIds = new Set(
      existingDrafts
        .map((draft) => draft.readingId)
        .filter((readingId) => Boolean(readingId)),
    );

    return drafts.map((draft) => {
      const parsed = parseLessonReadingFromFileName(draft.fileName);
      if (!parsed) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote:
            "Could not parse filename. Expected format like 03-01.mp3.",
          detectedLessonOrder: null,
          detectedReadingOrder: null,
        };
      }

      const { lessonOrder, readingOrder } = parsed;

      if (assignmentMode === "lesson") {
        const selectedLessonOrder = selectedLesson?.order;
        if (!selectedLessonOrder) {
          return {
            ...draft,
            autoAssigned: false,
            autoAssignNote: "Select lesson first to auto-assign this file.",
            detectedLessonOrder: lessonOrder,
            detectedReadingOrder: readingOrder,
          };
        }

        if (lessonOrder !== selectedLessonOrder) {
          return {
            ...draft,
            autoAssigned: false,
            autoAssignNote: `Filename lesson L${lessonOrder} does not match selected lesson L${selectedLessonOrder}.`,
            detectedLessonOrder: lessonOrder,
            detectedReadingOrder: readingOrder,
          };
        }

        const matchedReading = lessonReadingsByOrder.get(readingOrder);
        if (!matchedReading) {
          return {
            ...draft,
            autoAssigned: false,
            autoAssignNote: `No reading #${readingOrder} found in selected lesson.`,
            detectedLessonOrder: lessonOrder,
            detectedReadingOrder: readingOrder,
          };
        }

        if (usedReadingIds.has(matchedReading._id)) {
          return {
            ...draft,
            autoAssigned: false,
            autoAssignNote: `Reading #${readingOrder} already assigned by another uploaded file.`,
            detectedLessonOrder: lessonOrder,
            detectedReadingOrder: readingOrder,
          };
        }

        usedReadingIds.add(matchedReading._id);
        return {
          ...draft,
          readingId: matchedReading._id,
          autoAssigned: true,
          autoAssignNote: `Auto-assigned to reading #${readingOrder}.`,
          detectedLessonOrder: lessonOrder,
          detectedReadingOrder: readingOrder,
        };
      }

      const matchedLesson = lessonsByOrder.get(lessonOrder);
      if (!matchedLesson) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote: `Lesson L${lessonOrder} does not exist in selected course.`,
          detectedLessonOrder: lessonOrder,
          detectedReadingOrder: readingOrder,
        };
      }

      const matchedReading = courseReadingsByLessonAndOrder.get(
        `${lessonOrder}:${readingOrder}`,
      );
      if (!matchedReading) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote: `No reading #${readingOrder} found for lesson L${lessonOrder}.`,
          detectedLessonOrder: lessonOrder,
          detectedReadingOrder: readingOrder,
        };
      }

      if (usedReadingIds.has(matchedReading._id)) {
        return {
          ...draft,
          autoAssigned: false,
          autoAssignNote: `L${lessonOrder} #${readingOrder} already assigned by another uploaded file.`,
          detectedLessonOrder: lessonOrder,
          detectedReadingOrder: readingOrder,
        };
      }

      usedReadingIds.add(matchedReading._id);
      return {
        ...draft,
        readingId: matchedReading._id,
        autoAssigned: true,
        autoAssignNote: `Auto-assigned to L${lessonOrder} reading #${readingOrder}.`,
        detectedLessonOrder: lessonOrder,
        detectedReadingOrder: readingOrder,
      };
    });
  };

  const uploadQueuedFiles = async () => {
    if (!canManageAudio) {
      const message =
        assignmentMode === "course"
          ? "Select course before uploading audio."
          : "Select course and lesson before uploading audio.";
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
      const totalUploads = pendingUploads.length;
      let completedUploads = 0;
      let succeededUploads = 0;
      let failedUploads = 0;
      const progressToast = createProgressToast({
        id: `reading-audio-upload-${Date.now()}`,
        loadingTitle: "Reading audio upload in progress",
      });
      progressToast.update(
        `Processed 0/${totalUploads} files • 0 succeeded • 0 failed`,
      );

      const uploadResults = await mapWithConcurrency(
        pendingUploads,
        AUDIO_UPLOAD_CONCURRENCY,
        async (pending) => {
          const uploadScopeKey = resolveReadingAudioUploadScope({
            fileName: pending.file.name,
            courseId: scopeCourseId,
            assignmentMode,
            selectedLessonOrder: selectedLesson?.order,
          });
          let uploadSucceeded = false;

          try {
            let existingUploadedAudio = null;

            try {
              existingUploadedAudio = await findUploadedAdminAudioData(
                {
                  fileName: pending.file.name,
                  source: READING_AUDIO_UPLOAD_SOURCE,
                  purpose: READING_AUDIO_UPLOAD_PURPOSE,
                  scopeKey: uploadScopeKey || undefined,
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
                uploadScopeKey,
              };
            }

            const response = await uploadAdminMediaData(
              pending.file,
              accessToken,
              {
                mediaType: "audio",
                source: READING_AUDIO_UPLOAD_SOURCE,
                purpose: READING_AUDIO_UPLOAD_PURPOSE,
                scopeKey: uploadScopeKey || undefined,
              },
            );
            uploadSucceeded = true;

            return {
              pending,
              ok: true as const,
              response,
              reusedExistingUpload: false,
              uploadScopeKey,
            };
          } catch (error) {
            return {
              pending,
              ok: false as const,
              error: toErrorMessage(error),
            };
          } finally {
            completedUploads += 1;
            if (uploadSucceeded) {
              succeededUploads += 1;
            } else {
              failedUploads += 1;
            }

            progressToast.update(
              `Processed ${completedUploads}/${totalUploads} files • ${succeededUploads} succeeded • ${failedUploads} failed`,
            );
          }
        },
      );

      const uploadedBatchBase: UploadedAudioDraft[] = [];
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
            publicId: result.response.publicId,
            uploadScopeKey: result.uploadScopeKey,
            readingId: "",
            detectedLessonOrder: null,
            detectedReadingOrder: null,
            autoAssigned: false,
            autoAssignNote: "",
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
        const successMessage =
          reusedExistingCount > 0
            ? `${uploadedBatchBase.length} audio file(s) ready (${reusedExistingCount} reused from Cloudinary). ${autoAssignedCount} auto-assigned. Review mapping and save assignments.`
            : `${uploadedBatchBase.length} audio file(s) uploaded. ${autoAssignedCount} auto-assigned. Review mapping and save assignments.`;
        setStatusMessage(successMessage);

        if (failedFiles.length === 0) {
          progressToast.success(
            "Reading audio upload completed",
            successMessage,
          );
        }
      }

      if (failedFiles.length > 0) {
        const message =
          failedFiles.length === 1
            ? (failedFiles[0] ?? "Audio upload failed.")
            : `${failedFiles.length} audio upload(s) failed. Retry remaining files.`;
        setStatusMessage(message);
        progressToast.error(
          "Reading audio upload completed with issues",
          message,
        );
      }
    } finally {
      setIsUploading(false);
    }
  };

  const saveAssignments = async () => {
    if (!canManageAudio) {
      const message =
        assignmentMode === "course"
          ? "Select course before saving assignments."
          : "Select course and lesson before saving assignments.";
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

    let progressToast: ReturnType<typeof createProgressToast> | null = null;

    try {
      setIsSavingAssignments(true);
      const totalAssignments = uploadedDrafts.length;
      let completedAssignments = 0;
      let succeededAssignments = 0;
      let failedAssignments = 0;

      progressToast = createProgressToast({
        id: `reading-audio-save-${Date.now()}`,
        loadingTitle: "Saving reading audio assignments",
      });
      progressToast.update(
        `Processed 0/${totalAssignments} assignments • 0 saved • 0 failed`,
      );

      const saveResults = await mapWithConcurrency(
        uploadedDrafts,
        AUDIO_SAVE_CONCURRENCY,
        async (draft): Promise<SaveDraftResult> => {
          let saveSucceeded = false;

          try {
            const assignedReading = readingById.get(draft.readingId);
            const assignedLessonId = assignedReading
              ? resolveLinkedId(assignedReading.lesson) ||
                String(assignedReading.lesson || "")
              : "";
            const assignedLessonOrder =
              (assignedLessonId
                ? lessonOrderById.get(assignedLessonId)
                : undefined) ??
              draft.detectedLessonOrder ??
              undefined;
            const assignedReadingOrder =
              assignedReading?.order ?? draft.detectedReadingOrder ?? undefined;

            await updateAdminReadingData(draft.readingId, {
              listeningUrl: draft.url,
              listeningAudioMeta: {
                sourceFileName: draft.fileName,
                source: READING_AUDIO_UPLOAD_SOURCE,
                purpose: READING_AUDIO_UPLOAD_PURPOSE,
                uploadScopeKey: draft.uploadScopeKey || undefined,
                courseId: scopeCourseId || undefined,
                lessonOrder: assignedLessonOrder,
                readingOrder: assignedReadingOrder,
                cloudinaryPublicId: draft.publicId || undefined,
                assignedAt: new Date().toISOString(),
              },
            });
            saveSucceeded = true;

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
          } finally {
            completedAssignments += 1;
            if (saveSucceeded) {
              succeededAssignments += 1;
            } else {
              failedAssignments += 1;
            }

            progressToast?.update(
              `Processed ${completedAssignments}/${totalAssignments} assignments • ${succeededAssignments} saved • ${failedAssignments} failed`,
            );
          }
        },
      );

      const failedResults = saveResults.filter(
        (result): result is Extract<SaveDraftResult, { ok: false }> =>
          !result.ok,
      );

      await queryClient.invalidateQueries({
        queryKey: ["admin", "readings"],
      });

      if (failedResults.length === 0) {
        setUploadedDrafts([]);
        const message = `Saved listening audio for ${seenReadings.size} reading item(s).`;
        setStatusMessage(message);
        progressToast?.success("Reading audio assignments saved", message);
        return;
      }

      const failedDrafts = failedResults.map((result) => result.draft);
      const failedMessages = failedResults.map((result) => result.error);
      const savedCount = uploadedDrafts.length - failedDrafts.length;

      setUploadedDrafts(failedDrafts);
      const message = `${savedCount} assignment(s) saved. ${failedDrafts.length} failed and kept for retry.`;
      setStatusMessage(message);
      progressToast?.error(
        "Reading audio assignments saved with issues",
        failedMessages[0] ?? message,
      );
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      if (progressToast) {
        progressToast.error("Reading audio assignments failed", message);
      } else {
        toast.error("Reading audio assignments failed", {
          description: message,
        });
      }
    } finally {
      setIsSavingAssignments(false);
    }
  };

  return (
    <PageScaffold
      title="Reading Audio Assignment"
      description="Upload reading audio in bulk, auto-map by filename pattern (03-01.mp3), review, then save listening audio URLs."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="admin-pill">{readings.length} readings loaded</span>
          <span className="admin-pill">
            {assignmentMode === "course" ? "Course mode" : "Lesson mode"}
          </span>
          <Link to="/readings?mode=manage" className="admin-button h-8 px-3">
            Back To Readings Manage / Update
          </Link>
        </div>
      }
    >
      <AdminCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-foreground">
            Assignment Mode
          </h3>
          <span className="admin-pill">Auto filename mapping enabled</span>
        </div>

        <div className="inline-flex rounded-md border border-border/60 bg-muted/30 p-1">
          <button
            type="button"
            className={[
              "rounded-md px-3 py-1.5 text-sm font-semibold transition-colors",
              assignmentMode === "lesson"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            ].join(" ")}
            onClick={() => {
              setAssignmentMode("lesson");
              setStatusMessage("");
            }}
          >
            Lesson Mode
          </button>
          <button
            type="button"
            className={[
              "rounded-md px-3 py-1.5 text-sm font-semibold transition-colors",
              assignmentMode === "course"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            ].join(" ")}
            onClick={() => {
              setAssignmentMode("course");
              setStatusMessage("");
            }}
          >
            Course Mode
          </button>
        </div>

        <p className="text-sm text-muted-foreground">
          Filename pattern:{" "}
          <span className="font-medium text-foreground">03-01.mp3</span>. First
          two digits = lesson number, second group = reading order.
        </p>
        <p className="text-xs text-muted-foreground">
          Lesson mode requires selected course + lesson. Course mode requires
          selected course only and can assign across all lessons in that course.
        </p>
      </AdminCard>

      {isScopeLoading ? (
        <AdminCard className="space-y-3">
          <ContentLoadingSkeleton rows={2} compact />
        </AdminCard>
      ) : assignmentMode === "lesson" ? (
        <ScopeSelectorCard
          title="Scope Selection"
          description="Select course and lesson for targeted mapping within one lesson."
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
      ) : (
        <AdminCard className="space-y-3">
          <h3 className="text-base font-bold text-foreground">
            Course Scope Selection
          </h3>
          <p className="text-sm text-muted-foreground">
            Select course once, then upload filenames like 03-01.mp3 to
            auto-assign across all lessons in that course.
          </p>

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

          {!scopeCourseId ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Select course first.
            </p>
          ) : null}
        </AdminCard>
      )}

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Step 1: Upload Audio Files
            </h3>
            <p className="text-sm text-muted-foreground">
              Upload multiple files. The system auto-detects lesson/reading from
              filename and pre-fills mapping for manual verification.
            </p>
          </div>
          <span className="admin-pill">{pendingUploads.length} queued</span>
        </div>

        {!canManageAudio ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {assignmentMode === "course"
              ? "Select course first."
              : "Select course and lesson first."}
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
              Review auto-detected mappings, adjust if needed, then save in
              batch.
            </p>
          </div>
          <span className="admin-pill">{uploadedDrafts.length} uploaded</span>
        </div>

        {isReadingsLoading ? (
          <ContentLoadingSkeleton rows={3} compact />
        ) : readings.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            {assignmentMode === "course"
              ? "No readings found for selected course."
              : "No readings found in selected lesson."}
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
                    {draft.detectedLessonOrder !== null &&
                    draft.detectedReadingOrder !== null ? (
                      <p className="text-xs text-muted-foreground">
                        Detected L{draft.detectedLessonOrder} #
                        {draft.detectedReadingOrder}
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
                            ? "text-primary"
                            : "text-muted-foreground",
                        ].join(" ")}
                      >
                        {draft.autoAssignNote}
                      </p>
                    ) : null}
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
                              ? {
                                  ...item,
                                  readingId: nextReadingId,
                                  autoAssigned: false,
                                  autoAssignNote: nextReadingId
                                    ? "Manually selected reading."
                                    : "Assignment cleared.",
                                }
                              : item,
                          ),
                        );
                      }}
                      disabled={isSavingAssignments}
                    >
                      <option value="">Select reading</option>
                      {activeReadingOptions.map((option) => (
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
            {assignmentMode === "course"
              ? "Select course to preview existing reading audio URLs."
              : "Select lesson to preview existing reading audio URLs."}
          </p>
        ) : (
          <div className="space-y-2">
            {readings.map((reading) => (
              <div
                key={reading._id}
                className="rounded-md border border-border/50 bg-card/80 px-3 py-2"
              >
                <p className="text-sm font-medium text-foreground">
                  {assignmentMode === "course" ? (
                    <span className="mr-2 text-xs font-semibold text-muted-foreground">
                      L
                      {lessonOrderById.get(
                        resolveLinkedId(reading.lesson) ||
                          String(reading.lesson || ""),
                      ) ?? "?"}
                    </span>
                  ) : null}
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
    </PageScaffold>
  );
}
