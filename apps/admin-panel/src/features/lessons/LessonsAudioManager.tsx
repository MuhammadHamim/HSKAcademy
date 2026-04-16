import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import type { ICourse, ILesson } from "@repo/types";
import { Link } from "react-router";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import {
  findCourseById,
  formatFileSize,
  toCourseOptions,
  toErrorMessage,
  toLessonOptions,
} from "@/features/content/shared/helpers";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import { createProgressToast } from "@/lib/toast-feedback";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";
import {
  useAdminCoursesFirestoreQuery,
  useAdminLessonsFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import {
  findUploadedAdminAudioData,
  uploadAdminMediaData,
} from "@/features/content/services/admin-media-data.service";
import { updateAdminLessonData } from "@/features/lessons/services/admin-lesson-data.service";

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

type UploadedLessonAudioDraft = {
  id: string;
  fileName: string;
  size: number;
  url: string;
  lessonId: string;
  sequence: number | null;
  detectedLessonOrder: number | null;
  detectedSequence: number | null;
  autoAssigned: boolean;
  autoAssignNote: string;
  hasExistingAudio: boolean;
};

type SaveLessonAssignmentPlan = {
  lessonId: string;
  listeningAudioUrls: string[];
  drafts: UploadedLessonAudioDraft[];
};

type SaveLessonAssignmentResult =
  | {
      plan: SaveLessonAssignmentPlan;
      ok: true;
    }
  | {
      plan: SaveLessonAssignmentPlan;
      ok: false;
      error: string;
    };

const AUDIO_EXTENSION_PATTERN = /\.(mp3|m4a|wav|aac|ogg|webm|flac)$/i;
const LESSON_AUDIO_FILENAME_PATTERN = /^(\d{1,3})(?:-(\d{1,2}))?$/;
const AUDIO_UPLOAD_CONCURRENCY = 3;
const AUDIO_SAVE_CONCURRENCY = 4;
const LESSON_AUDIO_UPLOAD_SOURCE = "admin-panel";
const LESSON_AUDIO_UPLOAD_PURPOSE = "lessons-bulk-listening-audio";
const MAX_LISTENING_AUDIO_TRACKS = 5;

type ParsedLessonAudioTarget = {
  lessonOrder: number;
  sequence: number;
};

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

function parseLessonAudioTargetFromFileName(
  fileName: string,
): ParsedLessonAudioTarget | null {
  const baseName = fileName.replace(/\.[^/.]+$/, "").trim();
  if (!baseName) {
    return null;
  }

  const matched = baseName.match(LESSON_AUDIO_FILENAME_PATTERN);
  if (!matched) {
    return null;
  }

  const lessonOrder = Number(matched[1]);
  const sequence = matched[2] ? Number(matched[2]) : 1;

  if (!Number.isFinite(lessonOrder) || lessonOrder < 1) {
    return null;
  }

  if (
    !Number.isFinite(sequence) ||
    sequence < 1 ||
    sequence > MAX_LISTENING_AUDIO_TRACKS
  ) {
    return null;
  }

  return {
    lessonOrder,
    sequence,
  };
}

function buildLessonAudioScopeKey(params: {
  courseId: string;
  lessonOrder: number | null;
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
    scopeParts.push(`l${String(params.lessonOrder).padStart(2, "0")}`);
  }

  return scopeParts.join("-");
}

function normalizeLessonListeningTracks(lesson: ILesson): string[] {
  const fromList = Array.isArray(lesson.listeningAudioUrls)
    ? lesson.listeningAudioUrls
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, MAX_LISTENING_AUDIO_TRACKS)
    : [];

  if (fromList.length > 0) {
    return fromList;
  }

  const single = lesson.listeningAudioUrl?.trim() ?? "";
  return single ? [single] : [];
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
  const [uploadedDrafts, setUploadedDrafts] = useState<
    UploadedLessonAudioDraft[]
  >([]);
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
        normalizeLessonListeningTracks(lesson),
      ]),
    );
  }, [lessons]);

  const selectedCourse = findCourseById(courses, scopeCourseId);

  const canManageAudio = Boolean(selectedCourse);
  const isScopeLoading = coursesQuery.isLoading;
  const isLessonsLoading = Boolean(scopeCourseId) && lessonsQuery.isLoading;
  const assignmentSelectClass =
    "h-10 w-full rounded-md border border-border/60 bg-background/85 px-3 text-sm text-foreground outline-none transition-all focus:border-primary/40 focus:ring-2 focus:ring-primary/10";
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
    drafts: UploadedLessonAudioDraft[],
    existingDrafts: UploadedLessonAudioDraft[],
  ) => {
    const usedLessonSequenceKeys = new Set(
      existingDrafts
        .filter(
          (draft) =>
            Boolean(draft.lessonId) &&
            typeof draft.sequence === "number" &&
            draft.sequence >= 1,
        )
        .map((draft) => `${draft.lessonId}:${draft.sequence}`),
    );

    return drafts.map((draft) => {
      const parsedTarget = parseLessonAudioTargetFromFileName(draft.fileName);
      if (!parsedTarget) {
        return {
          ...draft,
          lessonId: "",
          sequence: null,
          autoAssigned: false,
          autoAssignNote:
            "No auto-map. Expected filename like 03.mp3 or 04-2.mp3.",
          detectedLessonOrder: null,
          detectedSequence: null,
          hasExistingAudio: false,
        };
      }

      const lessonOrder = parsedTarget.lessonOrder;
      const sequence = parsedTarget.sequence;

      const matchedLesson = lessonsByOrder.get(lessonOrder);
      if (!matchedLesson) {
        return {
          ...draft,
          lessonId: "",
          sequence: null,
          autoAssigned: false,
          autoAssignNote: `Lesson L${lessonOrder} does not exist in selected course.`,
          detectedLessonOrder: lessonOrder,
          detectedSequence: sequence,
          hasExistingAudio: false,
        };
      }

      const assignmentKey = `${matchedLesson._id}:${sequence}`;
      if (usedLessonSequenceKeys.has(assignmentKey)) {
        return {
          ...draft,
          lessonId: "",
          sequence: null,
          autoAssigned: false,
          autoAssignNote: `Lesson L${lessonOrder} track #${sequence} is already assigned by another uploaded file.`,
          detectedLessonOrder: lessonOrder,
          detectedSequence: sequence,
          hasExistingAudio: false,
        };
      }

      usedLessonSequenceKeys.add(assignmentKey);

      const existingTracks =
        existingAudioByLessonId.get(matchedLesson._id) ?? [];
      const existingTrackAtSequence = existingTracks[sequence - 1] ?? "";

      return {
        ...draft,
        lessonId: matchedLesson._id,
        sequence,
        autoAssigned: true,
        autoAssignNote: existingTrackAtSequence
          ? `Auto-assigned to lesson L${lessonOrder}, track #${sequence}. Existing track at this position will be replaced.`
          : `Auto-assigned to lesson L${lessonOrder}, track #${sequence}.`,
        detectedLessonOrder: lessonOrder,
        detectedSequence: sequence,
        hasExistingAudio: Boolean(existingTrackAtSequence),
      };
    });
  };

  const suggestSequenceForLesson = (params: {
    lessonId: string;
    currentDraftId: string;
  }): number | null => {
    const normalizedLessonId = params.lessonId.trim();
    if (!normalizedLessonId) {
      return null;
    }

    const usedSequences = new Set(
      uploadedDrafts
        .filter(
          (draft) =>
            draft.id !== params.currentDraftId &&
            draft.lessonId === normalizedLessonId &&
            typeof draft.sequence === "number" &&
            draft.sequence >= 1,
        )
        .map((draft) => draft.sequence as number),
    );

    const existingTracks =
      existingAudioByLessonId.get(normalizedLessonId) ?? [];

    for (
      let sequence = 1;
      sequence <= MAX_LISTENING_AUDIO_TRACKS;
      sequence += 1
    ) {
      if (usedSequences.has(sequence)) {
        continue;
      }

      const hasExistingTrack = Boolean(existingTracks[sequence - 1]);
      if (!hasExistingTrack) {
        return sequence;
      }
    }

    for (
      let sequence = 1;
      sequence <= MAX_LISTENING_AUDIO_TRACKS;
      sequence += 1
    ) {
      if (!usedSequences.has(sequence)) {
        return sequence;
      }
    }

    return null;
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
      const totalUploads = uploadsToProcess.length;
      let completedUploads = 0;
      let succeededUploads = 0;
      let failedUploads = 0;
      const progressToast = createProgressToast({
        id: targetUploadIds
          ? `lesson-audio-retry-${Date.now()}`
          : `lesson-audio-upload-${Date.now()}`,
        loadingTitle: targetUploadIds
          ? "Retrying failed lesson audio uploads"
          : "Lesson audio upload in progress",
      });
      progressToast.update(
        `Processed 0/${totalUploads} files • 0 succeeded • 0 failed`,
      );

      const uploadResults = await mapWithConcurrency(
        uploadsToProcess,
        AUDIO_UPLOAD_CONCURRENCY,
        async (pending) => {
          const parsedTarget = parseLessonAudioTargetFromFileName(
            pending.file.name,
          );
          const detectedLessonOrder = parsedTarget?.lessonOrder ?? null;
          const uploadScopeKey = buildLessonAudioScopeKey({
            courseId: scopeCourseId,
            lessonOrder: detectedLessonOrder,
          });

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
              existingUploadedAudio = await findUploadedAdminAudioData(
                {
                  fileName: pending.file.name,
                  source: LESSON_AUDIO_UPLOAD_SOURCE,
                  purpose: LESSON_AUDIO_UPLOAD_PURPOSE,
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

            const response = await uploadAdminMediaData(
              pending.file,
              accessToken,
              {
                mediaType: "audio",
                source: LESSON_AUDIO_UPLOAD_SOURCE,
                purpose: LESSON_AUDIO_UPLOAD_PURPOSE,
                scopeKey: uploadScopeKey || undefined,
              },
            );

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
            sequence: null,
            detectedLessonOrder: null,
            detectedSequence: null,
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
        const successMessage =
          reusedExistingCount > 0
            ? `${uploadedBatchBase.length} audio file(s) ready (${reusedExistingCount} reused from Cloudinary). ${autoAssignedCount} auto-assigned. Review mapping and save assignments.`
            : `${uploadedBatchBase.length} audio file(s) uploaded. ${autoAssignedCount} auto-assigned. Review mapping and save assignments.`;
        setStatusMessage(successMessage);

        if (failedFiles.length === 0) {
          progressToast.success(
            "Lesson audio upload completed",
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
          "Lesson audio upload completed with issues",
          message,
        );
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

    const unassigned = uploadedDrafts.filter(
      (draft) => !draft.lessonId || typeof draft.sequence !== "number",
    );
    if (unassigned.length > 0) {
      const message =
        "Select one lesson entry and one sequence (1-5) for every uploaded audio file before saving.";
      setStatusMessage(message);
      toast.error("Lesson assignment required", {
        description: message,
      });
      return;
    }

    const invalidSequenceDraft = uploadedDrafts.find(
      (draft) =>
        typeof draft.sequence !== "number" ||
        draft.sequence < 1 ||
        draft.sequence > MAX_LISTENING_AUDIO_TRACKS,
    );

    if (invalidSequenceDraft) {
      const message = `Invalid sequence for ${invalidSequenceDraft.fileName}. Sequence must be between 1 and ${MAX_LISTENING_AUDIO_TRACKS}.`;
      setStatusMessage(message);
      toast.error("Invalid sequence", {
        description: message,
      });
      return;
    }

    const seenLessonSequencePairs = new Set<string>();
    const duplicateLessonSequence = uploadedDrafts.find((draft) => {
      const pairKey = `${draft.lessonId}:${draft.sequence}`;
      if (seenLessonSequencePairs.has(pairKey)) {
        return true;
      }

      seenLessonSequencePairs.add(pairKey);
      return false;
    });

    if (duplicateLessonSequence) {
      const message =
        "Duplicate lesson + sequence mapping found in this batch. Keep one file per lesson sequence and retry.";
      setStatusMessage(message);
      toast.error("Duplicate lesson sequence", {
        description: message,
      });
      return;
    }

    const draftsByLessonId = new Map<string, UploadedLessonAudioDraft[]>();
    for (const draft of uploadedDrafts) {
      const lessonDrafts = draftsByLessonId.get(draft.lessonId) ?? [];
      lessonDrafts.push(draft);
      draftsByLessonId.set(draft.lessonId, lessonDrafts);
    }

    const assignmentPlans: SaveLessonAssignmentPlan[] = Array.from(
      draftsByLessonId.entries(),
    ).map(([lessonId, drafts]) => {
      const existingTracks = existingAudioByLessonId.get(lessonId) ?? [];
      const sequenceToUrl = new Map<number, string>();

      existingTracks.forEach((trackUrl, index) => {
        const normalized = trackUrl.trim();
        if (!normalized) {
          return;
        }

        sequenceToUrl.set(index + 1, normalized);
      });

      drafts.forEach((draft) => {
        sequenceToUrl.set(draft.sequence as number, draft.url.trim());
      });

      const listeningAudioUrls = Array.from(sequenceToUrl.entries())
        .sort((left, right) => left[0] - right[0])
        .map((entry) => entry[1])
        .filter(Boolean)
        .slice(0, MAX_LISTENING_AUDIO_TRACKS);

      return {
        lessonId,
        listeningAudioUrls,
        drafts,
      };
    });

    let progressToast: ReturnType<typeof createProgressToast> | null = null;

    try {
      setIsSavingAssignments(true);
      const totalAssignments = assignmentPlans.length;
      let completedAssignments = 0;
      let succeededAssignments = 0;
      let failedAssignments = 0;

      progressToast = createProgressToast({
        id: `lesson-audio-save-${Date.now()}`,
        loadingTitle: "Saving lesson listening playlists",
      });
      progressToast.update(
        `Processed 0/${totalAssignments} lesson assignments • 0 saved • 0 failed`,
      );

      const saveResults = await mapWithConcurrency(
        assignmentPlans,
        AUDIO_SAVE_CONCURRENCY,
        async (plan): Promise<SaveLessonAssignmentResult> => {
          let saveSucceeded = false;

          try {
            await updateAdminLessonData(
              plan.lessonId,
              {
                listeningAudioUrls: plan.listeningAudioUrls,
                listeningAudioUrl: plan.listeningAudioUrls[0] ?? "",
              },
              accessToken,
            );
            saveSucceeded = true;

            return {
              plan,
              ok: true,
            };
          } catch (error) {
            return {
              plan,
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
              `Processed ${completedAssignments}/${totalAssignments} lesson assignments • ${succeededAssignments} saved • ${failedAssignments} failed`,
            );
          }
        },
      );

      const failedResults = saveResults.filter(
        (
          result,
        ): result is Extract<SaveLessonAssignmentResult, { ok: false }> =>
          !result.ok,
      );

      await queryClient.invalidateQueries({
        queryKey: ["admin", "lessons"],
      });

      if (failedResults.length === 0) {
        setUploadedDrafts([]);
        const message = `Saved listening playlists for ${assignmentPlans.length} lesson(s).`;
        setStatusMessage(message);
        progressToast?.success("Lesson audio assignments saved", message);
        return;
      }

      const failedLessonIds = new Set(
        failedResults.map((result) => result.plan.lessonId),
      );
      const failedMessages = failedResults.map((result) => result.error);
      const savedCount = assignmentPlans.length - failedResults.length;

      setUploadedDrafts((current) =>
        current.filter((draft) => failedLessonIds.has(draft.lessonId)),
      );
      const message = `${savedCount} lesson assignment(s) saved. ${failedResults.length} lesson assignment(s) failed and were kept for retry.`;
      setStatusMessage(message);
      progressToast?.error(
        "Lesson audio assignments saved with issues",
        failedMessages[0] ?? message,
      );
    } catch (error) {
      const message = toErrorMessage(error);
      setStatusMessage(message);
      if (progressToast) {
        progressToast.error("Lesson audio assignments failed", message);
      } else {
        toast.error("Lesson audio assignments failed", {
          description: message,
        });
      }
    } finally {
      setIsSavingAssignments(false);
    }
  };

  return (
    <PageScaffold
      title="Lesson Listening Audio Assignment"
      description="Upload lesson listening audio in bulk, auto-map by filename patterns (03.mp3 or 04-2.mp3), review lesson + sequence, then save lesson listening playlists."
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
          <span className="font-medium text-foreground">03.mp3</span> or{" "}
          <span className="font-medium text-foreground">04-2.mp3</span>. First
          number = lesson order, optional second number = sequence.
        </p>
        <p className="text-xs text-muted-foreground">
          Non-matching filenames are uploaded but not auto-assigned. You can
          manually select lesson and sequence (1-5).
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
          <span className="admin-pill">{pendingUploads.length} queued</span>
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
              Review auto-detected lesson + sequence mappings, adjust manually
              when needed, then save in batch.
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
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem_auto] lg:items-end">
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
                        {draft.detectedSequence !== null
                          ? `, track #${draft.detectedSequence}`
                          : ""}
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
                        const suggestedSequence = nextLessonId
                          ? suggestSequenceForLesson({
                              lessonId: nextLessonId,
                              currentDraftId: draft.id,
                            })
                          : null;

                        setUploadedDrafts((current) =>
                          current.map((item) =>
                            item.id === draft.id
                              ? {
                                  ...item,
                                  lessonId: nextLessonId,
                                  sequence: nextLessonId
                                    ? suggestedSequence
                                    : null,
                                  hasExistingAudio: false,
                                  autoAssigned: false,
                                  autoAssignNote: nextLessonId
                                    ? suggestedSequence
                                      ? `Manually selected lesson. Sequence set to #${suggestedSequence}.`
                                      : "Manually selected lesson. Pick sequence (1-5)."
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
                        const existingTracks =
                          existingAudioByLessonId.get(option.value) ?? [];
                        const existingTrackCount = existingTracks.filter(
                          (track) => Boolean(track),
                        ).length;

                        return (
                          <option key={option.value} value={option.value}>
                            {existingTrackCount > 0
                              ? `${option.label} (${existingTrackCount} track${existingTrackCount > 1 ? "s" : ""} assigned)`
                              : option.label}
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 inline-block text-xs font-semibold text-muted-foreground">
                      Sequence
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={MAX_LISTENING_AUDIO_TRACKS}
                      className={assignmentSelectClass}
                      value={draft.sequence ?? ""}
                      onChange={(event) => {
                        const rawValue = event.target.value.trim();
                        const parsed = Number(rawValue);
                        const nextSequence =
                          rawValue &&
                          Number.isFinite(parsed) &&
                          Number.isInteger(parsed) &&
                          parsed >= 1 &&
                          parsed <= MAX_LISTENING_AUDIO_TRACKS
                            ? parsed
                            : null;

                        setUploadedDrafts((current) =>
                          current.map((item) => {
                            if (item.id !== draft.id) {
                              return item;
                            }

                            const existingTracks =
                              item.lessonId && item.lessonId.length > 0
                                ? (existingAudioByLessonId.get(item.lessonId) ??
                                  [])
                                : [];
                            const willReplaceExisting =
                              typeof nextSequence === "number" &&
                              Boolean(existingTracks[nextSequence - 1]);

                            return {
                              ...item,
                              sequence: nextSequence,
                              hasExistingAudio: willReplaceExisting,
                              autoAssigned: false,
                              autoAssignNote: !item.lessonId
                                ? "Select lesson first, then set sequence."
                                : nextSequence
                                  ? willReplaceExisting
                                    ? `Manually set to track #${nextSequence}. Existing track at this position will be replaced.`
                                    : `Manually set to track #${nextSequence}.`
                                  : `Set a sequence between 1 and ${MAX_LISTENING_AUDIO_TRACKS}.`,
                            };
                          }),
                        );
                      }}
                      disabled={isSavingAssignments}
                    />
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
              const currentTracks = normalizeLessonListeningTracks(lesson);

              return (
                <div
                  key={lesson._id}
                  className="rounded-md border border-border/50 bg-card/80 px-3 py-2"
                >
                  <p className="text-sm font-medium text-foreground">
                    L{lesson.order} {lesson.titleEn}
                  </p>
                  {currentTracks.length > 0 ? (
                    <div className="mt-1 space-y-1">
                      {currentTracks.map((trackUrl, index) => (
                        <p
                          key={`${lesson._id}-track-${index + 1}`}
                          className="break-all text-xs text-muted-foreground"
                        >
                          #{index + 1}: {trackUrl}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="break-all text-xs text-amber-600">
                      No listening audio assigned
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </AdminCard>
    </PageScaffold>
  );
}
