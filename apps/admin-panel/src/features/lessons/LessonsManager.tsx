import { useMemo, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import { GenericForm, SelectField, TextField } from "@repo/forms";
import { Link } from "react-router";
import { toast } from "sonner";
import type { ICourse, ILesson } from "@repo/types";
import { z } from "zod";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { ConfirmActionDialog } from "@/features/content/shared/ConfirmActionDialog";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import { DestructiveActionButton } from "@/features/content/shared/DestructiveActionButton";
import { LivePinyinAutoFill } from "@/features/content/shared/LivePinyinSync";
import {
  toCourseOptions,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { LessonBulkCreatePanel } from "@/features/lessons/LessonBulkCreatePanel";
import {
  useAdminCoursesFirestoreQuery,
  useAdminLessonsFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import {
  createAdminLessonData,
  deleteAdminLessonData,
  toggleAdminLessonPublishData,
  updateAdminLessonData,
} from "@/features/lessons/services/admin-lesson-data.service";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import { runCrudActionToast, toastStatusUpdate } from "@/lib/toast-feedback";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";
import { LessonListeningAudioPlaylistField } from "@/features/lessons/LessonListeningAudioPlaylistField";

type LessonsManagerProps = {
  accessToken: string;
};

const lessonSchema = z.object({
  course: z.string().min(1),
  slug: z.string().min(1),
  type: z.enum(["standard", "workbook"]).default("standard"),
  titleZh: z.string().min(1),
  titlePinyin: z.string().default(""),
  titleEn: z.string().min(1),
  listeningAudioUrls: z.array(z.string().trim().url()).max(5).default([]),
  order: z.coerce.number().int().min(1),
});

const lessonFilterSchema = z.object({
  course: z.string().default(""),
});

type LessonValues = z.infer<typeof lessonSchema>;
type LessonFilterValues = z.infer<typeof lessonFilterSchema>;

export function LessonsManager({ accessToken }: LessonsManagerProps) {
  const queryClient = useQueryClient();

  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const [editingLesson, setEditingLesson] = useState<ILesson | null>(null);
  const [, setStatusMessage] = useState("");
  const [filterFormSeed, setFilterFormSeed] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDeleteLesson, setPendingDeleteLesson] =
    useState<ILesson | null>(null);
  const [isDeletingLesson, setIsDeletingLesson] = useState(false);
  const [pendingPublishLessonId, setPendingPublishLessonId] = useState<
    string | null
  >(null);

  const coursesQuery = useAdminCoursesFirestoreQuery({
    staleTime: ADMIN_COURSES_STALE_TIME_MS,
  });

  const courses = (coursesQuery.data ?? []) as ICourse[];

  const lessonsQuery = useAdminLessonsFirestoreQuery(
    {
      course: scopeCourseId || undefined,
      limit: 300,
      sort: "order",
    },
    {
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const lessons = lessonsQuery.data ?? [];
  const isScopeLoading = coursesQuery.isLoading;
  const isLessonsLoading = lessonsQuery.isLoading;
  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["admin", "lessons"] });
  }

  const handleStatusUpdate = (message: string) => {
    setStatusMessage(message);
    toastStatusUpdate(message, {
      infoTitle: "Lesson bulk update",
      errorTitle: "Lesson bulk update failed",
      skipInfoPattern: /created successfully/i,
    });
  };

  return (
    <PageScaffold
      title="Lesson Management"
      description="Select course, create ordered lessons, use JSON bulk create, and keep publication state aligned with course structure."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="admin-pill">{lessons.length} lessons loaded</span>
          <Link to="/lessons/audio" className="admin-button h-8 px-3">
            Lesson Audio Assignment
          </Link>
        </div>
      }
    >
      <AdminCard className="space-y-4">
        <div>
          <h3 className="text-base font-bold text-foreground">Lesson Scope</h3>
          <p className="text-sm text-muted-foreground">
            Choose a course to filter and manage lesson records.
          </p>
        </div>

        <GenericForm<LessonFilterValues>
          key={`lesson-filter-${filterFormSeed}`}
          schema={lessonFilterSchema}
          initialValues={{ course: scopeCourseId }}
          onSubmit={async (values) => {
            setScopeCourseId(values.course);
            setEditingLesson(null);
            setStatusMessage("");
          }}
        >
          {isScopeLoading ? (
            <ContentLoadingSkeleton rows={1} compact />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <SelectField<LessonFilterValues>
                name="course"
                label="Course"
                options={courseOptions}
                placeholder="All courses"
              />
              <button
                type="submit"
                className="admin-button admin-button-primary h-10"
              >
                Apply Filter
              </button>
            </div>
          )}
        </GenericForm>
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">
            {editingLesson ? "Update Lesson" : "Create Lesson"}
          </h3>
          {editingLesson ? (
            <button
              type="button"
              className="admin-button"
              onClick={() => setEditingLesson(null)}
              disabled={isSubmitting}
            >
              Cancel Edit
            </button>
          ) : null}
        </div>

        <GenericForm<LessonValues>
          key={editingLesson?._id ?? `create-lesson-${scopeCourseId}`}
          schema={lessonSchema}
          initialValues={{
            course:
              typeof editingLesson?.course === "string"
                ? editingLesson.course
                : (editingLesson?.course?._id ?? scopeCourseId),
            slug: editingLesson?.slug ?? "",
            type: editingLesson?.type ?? "standard",
            titleZh: editingLesson?.titleZh ?? "",
            titlePinyin: editingLesson?.titlePinyin ?? "",
            titleEn: editingLesson?.titleEn ?? "",
            listeningAudioUrls: editingLesson?.listeningAudioUrls?.length
              ? editingLesson.listeningAudioUrls
              : editingLesson?.listeningAudioUrl
                ? [editingLesson.listeningAudioUrl]
                : [],
            order: editingLesson?.order ?? 1,
          }}
          onSubmit={async (values) => {
            try {
              setIsSubmitting(true);

              const isEditing = Boolean(editingLesson);
              const successMessage = isEditing
                ? "Lesson updated successfully"
                : "Lesson created successfully";

              const listeningAudioUrls = Array.from(
                new Set(
                  values.listeningAudioUrls
                    .map((item) => item.trim())
                    .filter(Boolean),
                ),
              ).slice(0, 5);

              const payload: Partial<ILesson> = {
                ...values,
                listeningAudioUrls,
                ...(listeningAudioUrls[0]
                  ? { listeningAudioUrl: listeningAudioUrls[0] }
                  : {}),
              };

              if (!editingLesson && listeningAudioUrls.length === 0) {
                delete payload.listeningAudioUrls;
                delete payload.listeningAudioUrl;
              }

              if (editingLesson) {
                await runCrudActionToast(
                  () =>
                    updateAdminLessonData(
                      editingLesson._id,
                      payload,
                      accessToken,
                    ),
                  {
                    action: "update",
                    loadingTitle: "Updating lesson",
                    loadingDescription: "Saving lesson changes...",
                    successTitle: "Lesson updated",
                    successDescription: "Lesson updated successfully.",
                    errorTitle: "Lesson save failed",
                    errorDescription: (error) => toErrorMessage(error),
                  },
                );
                setEditingLesson(null);
              } else {
                await runCrudActionToast(
                  () => createAdminLessonData(payload, accessToken),
                  {
                    action: "create",
                    loadingTitle: "Creating lesson",
                    loadingDescription: "Adding a new lesson...",
                    successTitle: "Lesson created",
                    successDescription: "Lesson created successfully.",
                    errorTitle: "Lesson save failed",
                    errorDescription: (error) => toErrorMessage(error),
                  },
                );
              }

              setStatusMessage(successMessage);

              await refresh();
              setFilterFormSeed((seed) => seed + 1);
            } catch (error) {
              const message = toErrorMessage(error);
              setStatusMessage(message);
            } finally {
              setIsSubmitting(false);
            }
          }}
        >
          <div className="admin-form-grid">
            <SelectField<LessonValues>
              name="course"
              label="Course"
              options={courseOptions}
              placeholder="Select course"
              className="xl:col-span-4"
            />
            <TextField<LessonValues>
              name="slug"
              label="Slug"
              className="xl:col-span-3"
            />
            <SelectField<LessonValues>
              name="type"
              label="Type"
              options={[
                { value: "standard", label: "Standard" },
                { value: "workbook", label: "Workbook" },
              ]}
              className="xl:col-span-3"
            />
            <TextField<LessonValues>
              name="order"
              type="number"
              label="Order"
              className="xl:col-span-2"
            />
            <TextField<LessonValues>
              name="titleEn"
              label="Title EN"
              className="xl:col-span-4"
            />
            <TextField<LessonValues>
              name="titleZh"
              label="Title ZH"
              className="xl:col-span-4"
            />
            <TextField<LessonValues>
              name="titlePinyin"
              label="Title Pinyin"
              className="xl:col-span-4"
            />
            <LessonListeningAudioPlaylistField<LessonValues>
              name="listeningAudioUrls"
              label="Listening Audio Sequence (Lesson-wide)"
              accessToken={accessToken}
              className="xl:col-span-12"
              description="Learner Listening plays these tracks in order as one continuous lesson sequence."
            />
          </div>

          <LivePinyinAutoFill<LessonValues>
            sourceName={"titleZh"}
            targetName={"titlePinyin"}
          />

          <div className="mt-4">
            <button
              type="submit"
              className="admin-button admin-button-primary"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? editingLesson
                  ? "Updating..."
                  : "Creating..."
                : editingLesson
                  ? "Update Lesson"
                  : "Create Lesson"}
            </button>
          </div>
        </GenericForm>
      </AdminCard>

      {editingLesson ? null : (
        <AdminCard className="space-y-4">
          <div>
            <h3 className="text-lg font-bold text-foreground">
              Bulk Create Lessons (JSON)
            </h3>
            <p className="text-sm text-muted-foreground">
              Paste strict JSON, auto-fill lesson rows, review, then create all
              lessons in one submit.
            </p>
          </div>

          <LessonBulkCreatePanel
            accessToken={accessToken}
            defaultCourseId={scopeCourseId}
            courseOptions={courseOptions}
            disabled={isSubmitting || isDeletingLesson}
            onStatus={handleStatusUpdate}
            onCreated={async (_createdCount) => {
              await refresh();
              setFilterFormSeed((seed) => seed + 1);
            }}
          />
        </AdminCard>
      )}

      <AdminCard className="space-y-3">
        <h3 className="text-lg font-bold text-foreground">Existing Lessons</h3>

        {isLessonsLoading ? (
          <ContentLoadingSkeleton rows={4} />
        ) : lessons.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            No lessons found for selected scope.
          </p>
        ) : (
          lessons.map((lesson) => (
            <div
              key={lesson._id}
              className="admin-subtle-card flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <strong className="wrap-break-word text-base font-bold leading-snug text-foreground">
                    #{lesson.order} {lesson.titleEn}
                  </strong>
                  <span className="admin-pill self-start">{lesson.type}</span>
                </div>
                <div className="wrap-break-word text-sm text-muted-foreground">
                  {lesson.slug}
                </div>
              </div>

              <div className="grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  className="admin-button w-full justify-center sm:w-auto"
                  disabled={Boolean(
                    pendingPublishLessonId || isSubmitting || isDeletingLesson,
                  )}
                  onClick={() => setEditingLesson(lesson)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="admin-button w-full justify-center sm:w-auto"
                  disabled={Boolean(
                    pendingPublishLessonId || isSubmitting || isDeletingLesson,
                  )}
                  onClick={async () => {
                    try {
                      setPendingPublishLessonId(lesson._id);
                      await toggleAdminLessonPublishData(
                        lesson._id,
                        accessToken,
                      );
                      const message = lesson.isPublished
                        ? "Lesson unpublished"
                        : "Lesson published";
                      setStatusMessage(message);
                      toast.success(message);
                      await refresh();
                    } catch (error) {
                      const message = toErrorMessage(error);
                      setStatusMessage(message);
                      toast.error("Publish update failed", {
                        description: message,
                      });
                    } finally {
                      setPendingPublishLessonId(null);
                    }
                  }}
                >
                  {pendingPublishLessonId === lesson._id
                    ? "Saving..."
                    : lesson.isPublished
                      ? "Unpublish"
                      : "Publish"}
                </button>

                <DestructiveActionButton
                  className="w-full justify-center sm:w-auto"
                  onClick={() => setPendingDeleteLesson(lesson)}
                  isPending={
                    isDeletingLesson && pendingDeleteLesson?._id === lesson._id
                  }
                  disabled={Boolean(pendingPublishLessonId || isSubmitting)}
                />
              </div>
            </div>
          ))
        )}
      </AdminCard>

      <ConfirmActionDialog
        open={Boolean(pendingDeleteLesson)}
        title="Delete lesson?"
        description={
          pendingDeleteLesson
            ? `This will permanently delete lesson #${pendingDeleteLesson.order} (${pendingDeleteLesson.titleEn}).`
            : "This action cannot be undone."
        }
        confirmLabel="Delete"
        isConfirming={isDeletingLesson}
        onOpenChange={(open) => {
          if (!open && !isDeletingLesson) {
            setPendingDeleteLesson(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteLesson) {
            return;
          }

          try {
            setIsDeletingLesson(true);
            await runCrudActionToast(
              () => deleteAdminLessonData(pendingDeleteLesson._id, accessToken),
              {
                action: "delete",
                loadingTitle: "Deleting lesson",
                loadingDescription: "Removing lesson permanently...",
                successTitle: "Lesson deleted",
                successDescription: "Lesson deleted successfully.",
                errorTitle: "Delete failed",
                errorDescription: (error) => toErrorMessage(error),
              },
            );
            setStatusMessage("Lesson deleted successfully");
            if (editingLesson?._id === pendingDeleteLesson._id) {
              setEditingLesson(null);
            }
            setPendingDeleteLesson(null);
            await refresh();
          } catch (error) {
            const message = toErrorMessage(error);
            setStatusMessage(message);
          } finally {
            setIsDeletingLesson(false);
          }
        }}
      />
    </PageScaffold>
  );
}
