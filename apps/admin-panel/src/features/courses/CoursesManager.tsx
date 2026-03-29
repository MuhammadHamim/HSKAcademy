import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GenericForm, TextField, TextareaField } from "@repo/forms";
import { z } from "zod";
import { PageScaffold, AdminCard } from "@/components/admin/PageScaffold";
import {
  createCourse,
  deleteCourse,
  fetchCourses,
  hskQueryKeys,
  toggleCoursePublish,
  updateCourse,
} from "@repo/queries";
import type { ICourse } from "@repo/types";
import { LivePinyinSync } from "@/features/content/shared/LivePinyinSync";
import { getStatusBannerClass } from "@/features/content/shared/helpers";

type CoursesManagerProps = {
  accessToken: string;
};

const courseSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  level: z.coerce.number().int().min(1).max(9),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().min(1),
  description: z.string().default(""),
  order: z.coerce.number().int().default(0),
});

export function CoursesManager({ accessToken }: CoursesManagerProps) {
  const queryClient = useQueryClient();
  const [editingCourse, setEditingCourse] = useState<ICourse | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const coursesQuery = useQuery({
    queryKey: hskQueryKeys.courses,
    queryFn: () => fetchCourses({ sort: "order" }),
  });

  const courses = coursesQuery.data ?? [];

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: hskQueryKeys.courses });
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
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">
            {editingCourse ? "Update Course" : "Create Course"}
          </h3>
          {editingCourse ? (
            <button
              type="button"
              className="admin-button"
              onClick={() => setEditingCourse(null)}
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
            titleZh: editingCourse?.titleZh ?? "",
            titleEn: editingCourse?.titleEn ?? "",
            titlePinyin: editingCourse?.titlePinyin ?? "",
            description: editingCourse?.description ?? "",
            order: editingCourse?.order ?? 0,
          }}
          onSubmit={async (values) => {
            if (editingCourse) {
              await updateCourse(editingCourse._id, values, accessToken);
              setEditingCourse(null);
              setStatusMessage("Course updated successfully");
            } else {
              await createCourse(values, accessToken);
              setStatusMessage("Course created successfully");
            }
            await refresh();
          }}
        >
          <LivePinyinSync sourceName="titleZh" targetName="titlePinyin" />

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
              <TextField name="order" label="Order" type="number" />
            </div>
            <div className="xl:col-span-4">
              <TextField name="titleEn" label="Title EN" />
            </div>
            <div className="xl:col-span-4">
              <TextField name="titleZh" label="Title ZH" />
            </div>
            <div className="xl:col-span-4">
              <TextField name="titlePinyin" label="Pinyin" />
            </div>
            <div className="xl:col-span-12">
              <TextareaField name="description" label="Description" rows={3} />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="admin-button admin-button-primary" type="submit">
              {editingCourse ? "Update Course" : "Create Course"}
            </button>
          </div>
        </GenericForm>
      </AdminCard>

      <AdminCard className="space-y-3">
        <h3 className="text-lg font-bold text-foreground">Existing Courses</h3>
        {statusMessage ? (
          <p className={getStatusBannerClass(statusMessage)}>{statusMessage}</p>
        ) : null}
        {courses.map((course) => (
          <div
            key={course._id}
            className="admin-subtle-card flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <strong className="truncate text-base font-bold text-foreground">
                  {course.titleEn}
                </strong>
                <span className="admin-pill self-start">
                  HSK {course.level}
                </span>
              </div>
              <div className="truncate text-sm text-muted-foreground">
                {course.slug}
              </div>
            </div>

            <div className="grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <button
                className="admin-button w-full justify-center sm:w-auto"
                type="button"
                onClick={async () => {
                  await toggleCoursePublish(course._id, accessToken);
                  setStatusMessage(
                    course.isPublished
                      ? "Course unpublished"
                      : "Course published",
                  );
                  await refresh();
                }}
              >
                {course.isPublished ? "Unpublish" : "Publish"}
              </button>
              <button
                type="button"
                className="admin-button w-full justify-center sm:w-auto"
                onClick={() => setEditingCourse(course)}
              >
                Edit
              </button>
              <button
                type="button"
                className="admin-button w-full justify-center sm:w-auto"
                onClick={async () => {
                  await deleteCourse(course._id, accessToken);
                  setStatusMessage("Course deleted successfully");
                  await refresh();
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </AdminCard>
    </PageScaffold>
  );
}
