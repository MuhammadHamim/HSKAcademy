import { useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import { GenericForm, SelectField, TextField, TextareaField } from "@repo/forms";
import { z } from "zod";
import { toast } from "sonner";
import { PageScaffold, AdminCard } from "@/components/admin/PageScaffold";
import { LivePinyinAutoFill } from "@/features/content/shared/LivePinyinSync";
import { ConfirmActionDialog } from "@/features/content/shared/ConfirmActionDialog";
import { ContentLoadingSkeleton } from "@/features/content/shared/ContentLoadingSkeleton";
import { DestructiveActionButton } from "@/features/content/shared/DestructiveActionButton";
import type { ICourse } from "@repo/types";
import { toErrorMessage } from "@/features/content/shared/helpers";
import { useAdminCoursesFirestoreQuery } from "@/features/content/shared/admin-firestore-queries";
import { ADMIN_COURSES_STALE_TIME_MS } from "@/lib/query-stale-times";
import { runCrudActionToast } from "@/lib/toast-feedback";
import {
  createAdminCourseData,
  deleteAdminCourseData,
  toggleAdminCoursePublishData,
  updateAdminCourseData,
} from "@/features/courses/services/admin-course-data.service";

type CoursesManagerProps = {
  accessToken: string;
};

const ADMIN_COURSES_QUERY_KEY = ["admin", "courses", "firestore"] as const;

const courseSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  level: z.coerce.number().int().min(1).max(9),
  version: z.enum(["HSK2.0", "HSK3.0"]).default("HSK2.0"),
  titleZh: z.string().min(1),
  titlePinyin: z.string().default(""),
  titleEn: z.string().min(1),
  description: z.string().default(""),
  order: z.coerce.number().int().default(0),
});

export function CoursesManager({ accessToken }: CoursesManagerProps) {
  const queryClient = useQueryClient();
  const [editingCourse, setEditingCourse] = useState<ICourse | null>(null);
  const [, setStatusMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDeleteCourse, setPendingDeleteCourse] =
    useState<ICourse | null>(null);
  const [isDeletingCourse, setIsDeletingCourse] = useState(false);
  const [pendingPublishCourseId, setPendingPublishCourseId] = useState<
    string | null
  >(null);

  const coursesQuery = useAdminCoursesFirestoreQuery({
    staleTime: ADMIN_COURSES_STALE_TIME_MS,
  });

  const courses = coursesQuery.data ?? [];
  const isCoursesLoading = coursesQuery.isLoading;
  const coursesErrorMessage = coursesQuery.isError
    ? toErrorMessage(coursesQuery.error)
    : "";

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ADMIN_COURSES_QUERY_KEY });
  }

  return (
    <PageScaffold
      title="Course Management"
      description="Create, order, and publish HSK coursesScope Selection."
      actions={
        <span className="admin-pill">{courses.length} courses total</span>
      }
    >
      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">
            {editingCourse ? "Update Course" : "Create Course"}
          </h3>
          {editingCourse ? (
            <button
              type="button"
              className="admin-button"
              onClick={() => setEditingCourse(null)}
              disabled={isSubmitting}
            >
              Cancel edit
            </button>
          ) : null}
        </div>

        <GenericForm
          key={editingCourse?._id ?? "create-course"}
          schema={courseSchema}
          initialValues={{
            name: editingCourse?.name ?? "",
            slug: editingCourse?.slug ?? "",
            level: editingCourse?.level ?? 1,
            version: editingCourse?.version ?? "HSK2.0",
            titleZh: editingCourse?.titleZh ?? "",
            titlePinyin: editingCourse?.titlePinyin ?? "",
            titleEn: editingCourse?.titleEn ?? "",
            description: editingCourse?.description ?? "",
            order: editingCourse?.order ?? 0,
          }}
          onSubmit={async (values) => {
            try {
              setIsSubmitting(true);

              const isEditing = Boolean(editingCourse);
              const successMessage = isEditing
                ? "Course updated successfully"
                : "Course created successfully";

              if (editingCourse) {
                await runCrudActionToast(
                  () =>
                    updateAdminCourseData(
                      editingCourse._id,
                      values,
                      accessToken,
                    ),
                  {
                    action: "update",
                    loadingTitle: "Updating course",
                    loadingDescription: "Saving course changes...",
                    successTitle: "Course updated",
                    successDescription: "Course updated successfully.",
                    errorTitle: "Course save failed",
                    errorDescription: (error) => toErrorMessage(error),
                  },
                );
                setEditingCourse(null);
              } else {
                await runCrudActionToast(
                  () => createAdminCourseData(values, accessToken),
                  {
                    action: "create",
                    loadingTitle: "Creating course",
                    loadingDescription: "Adding a new course...",
                    successTitle: "Course created",
                    successDescription: "Course created successfully.",
                    errorTitle: "Course save failed",
                    errorDescription: (error) => toErrorMessage(error),
                  },
                );
              }

              setStatusMessage(successMessage);

              await refresh();
            } catch (error) {
              const message = toErrorMessage(error);
              setStatusMessage(message);
            } finally {
              setIsSubmitting(false);
            }
          }}
        >
          <div className="admin-form-grid">
            <div className="xl:col-span-3">
              <TextField name="name" label="Name" />
            </div>
            <div className="xl:col-span-3">
              <TextField name="slug" label="Slug" />
            </div>
            <div className="xl:col-span-2">
              <TextField name="level" label="Level" type="number" />
            </div>
            <div className="xl:col-span-2">
              <SelectField name="version" label="Version" options={[{ value: "HSK2.0", label: "HSK 2.0" }, { value: "HSK3.0", label: "HSK 3.0" }]} />
            </div>
            <div className="xl:col-span-2">
              <TextField name="order" label="Order" type="number" />
            </div>
            <div className="xl:col-span-4">
              <TextField name="titleEn" label="Title EN" />
            </div>
            <div className="xl:col-span-4">
              <TextField name="titleZh" label="Title ZH" />
            </div>
            <div className="xl:col-span-4">
              <TextField name="titlePinyin" label="Title Pinyin" />
            </div>
            <div className="xl:col-span-12">
              <TextareaField name="description" label="Description" rows={3} />
            </div>
          </div>

          <LivePinyinAutoFill
            sourceName={"titleZh"}
            targetName={"titlePinyin"}
          />

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              className="admin-button admin-button-primary"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? editingCourse
                  ? "Updating..."
                  : "Creating..."
                : editingCourse
                  ? "Update Course"
                  : "Create Course"}
            </button>
          </div>
        </GenericForm>
      </AdminCard>

      <AdminCard className="space-y-3">
        <h3 className="text-lg font-bold text-foreground">Existing Courses</h3>
        {isCoursesLoading ? (
          <ContentLoadingSkeleton rows={4} />
        ) : coursesQuery.isError ? (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Unable to load courses. {coursesErrorMessage}
          </p>
        ) : courses.length === 0 ? (
          <p className="rounded-md border border-border/60 bg-muted/20 px-3 py-2 text-sm text-muted-foreground">
            No courses found.
          </p>
        ) : (
          courses.map((course) => (
            <div
              key={course._id}
              className="admin-subtle-card flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <strong className="wrap-break-word text-base font-bold leading-snug text-foreground">
                    {course.titleEn}
                  </strong>
                  <span className="admin-pill self-start">
                    HSK {course.level}
                  </span>
                  <span className="admin-pill self-start">{course.version}</span>
                </div>
                <div className="wrap-break-word text-sm text-muted-foreground">
                  {course.slug}
                </div>
              </div>

              <div className="grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                <button
                  className="admin-button w-full justify-center sm:w-auto"
                  type="button"
                  disabled={Boolean(
                    pendingPublishCourseId || isSubmitting || isDeletingCourse,
                  )}
                  onClick={async () => {
                    try {
                      setPendingPublishCourseId(course._id);
                      await toggleAdminCoursePublishData(
                        course._id,
                        accessToken,
                      );
                      const message = course.isPublished
                        ? "Course unpublished"
                        : "Course published";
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
                      setPendingPublishCourseId(null);
                    }
                  }}
                >
                  {pendingPublishCourseId === course._id
                    ? "Saving..."
                    : course.isPublished
                      ? "Unpublish"
                      : "Publish"}
                </button>
                <button
                  type="button"
                  className="admin-button w-full justify-center sm:w-auto"
                  disabled={Boolean(
                    pendingPublishCourseId || isSubmitting || isDeletingCourse,
                  )}
                  onClick={() => setEditingCourse(course)}
                >
                  Edit
                </button>

                <DestructiveActionButton
                  className="w-full justify-center sm:w-auto"
                  onClick={() => setPendingDeleteCourse(course)}
                  isPending={
                    isDeletingCourse && pendingDeleteCourse?._id === course._id
                  }
                  disabled={Boolean(pendingPublishCourseId || isSubmitting)}
                />
              </div>
            </div>
          ))
        )}
      </AdminCard>

      <ConfirmActionDialog
        open={Boolean(pendingDeleteCourse)}
        title="Delete course?"
        description={
          pendingDeleteCourse
            ? `This will permanently delete \"${pendingDeleteCourse.titleEn}\".`
            : "This action cannot be undone."
        }
        confirmLabel="Delete"
        isConfirming={isDeletingCourse}
        onOpenChange={(open) => {
          if (!open && !isDeletingCourse) {
            setPendingDeleteCourse(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeleteCourse) {
            return;
          }

          try {
            setIsDeletingCourse(true);
            await runCrudActionToast(
              () => deleteAdminCourseData(pendingDeleteCourse._id, accessToken),
              {
                action: "delete",
                loadingTitle: "Deleting course",
                loadingDescription: "Removing course permanently...",
                successTitle: "Course deleted",
                successDescription: "Course deleted successfully.",
                errorTitle: "Delete failed",
                errorDescription: (error) => toErrorMessage(error),
              },
            );
            setStatusMessage("Course deleted successfully");
            setPendingDeleteCourse(null);
            if (editingCourse?._id === pendingDeleteCourse._id) {
              setEditingCourse(null);
            }
            await refresh();
          } catch (error) {
            const message = toErrorMessage(error);
            setStatusMessage(message);
          } finally {
            setIsDeletingCourse(false);
          }
        }}
      />
    </PageScaffold>
  );
}
