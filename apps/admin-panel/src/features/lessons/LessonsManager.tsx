import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GenericForm, SelectField, TextField } from "@repo/forms";
import {
  createLesson,
  deleteLesson,
  fetchCourses,
  hskQueryKeys,
  toggleLessonPublish,
  updateLesson,
  useAdminListQuery,
} from "@repo/queries";
import type { ICourse, ILesson } from "@repo/types";
import { z } from "zod";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import { AudioUrlField } from "@/features/content/shared/AudioUrlField";
import { LivePinyinSync } from "@/features/content/shared/LivePinyinSync";
import {
  getStatusBannerClass,
  toCourseOptions,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";

type LessonsManagerProps = {
  accessToken: string;
};

const lessonSchema = z.object({
  course: z.string().min(1),
  slug: z.string().min(1),
  type: z.enum(["standard", "workbook"]).default("standard"),
  titleZh: z.string().min(1),
  titleEn: z.string().min(1),
  titlePinyin: z.string().min(1),
  listeningAudioUrl: z.string().trim().url().or(z.literal("")).default(""),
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
  const [statusMessage, setStatusMessage] = useState("");
  const [filterFormSeed, setFilterFormSeed] = useState(0);

  const coursesQuery = useQuery({
    queryKey: hskQueryKeys.courses,
    queryFn: () => fetchCourses({ sort: "order" }),
  });

  const courses = (coursesQuery.data ?? []) as ICourse[];

  const lessonsQuery = useAdminListQuery<ILesson[]>("lessons", accessToken, {
    course: scopeCourseId || undefined,
    limit: 300,
    sort: "order",
  });

  const lessons = lessonsQuery.data ?? [];
  const courseOptions = useMemo(() => toCourseOptions(courses), [courses]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["admin", "lessons"] });
  }

  return (
    <PageScaffold
      title="Lesson Management"
      description="Select course, create ordered lessons, and keep publication state aligned with course structure."
      actions={
        <span className="admin-pill">{lessons.length} lessons loaded</span>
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
          <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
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
        </GenericForm>
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">
            {editingLesson ? "Update Lesson" : "Create Lesson"}
          </h3>
          {editingLesson ? (
            <button
              type="button"
              className="admin-button"
              onClick={() => setEditingLesson(null)}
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
            titleEn: editingLesson?.titleEn ?? "",
            titlePinyin: editingLesson?.titlePinyin ?? "",
            listeningAudioUrl: editingLesson?.listeningAudioUrl ?? "",
            order: editingLesson?.order ?? 1,
          }}
          onSubmit={async (values) => {
            try {
              const listeningAudioUrl = values.listeningAudioUrl.trim();
              const payload: Partial<LessonValues> = {
                ...values,
                listeningAudioUrl,
              };
              if (!editingLesson && !listeningAudioUrl) {
                delete payload.listeningAudioUrl;
              }

              if (editingLesson) {
                await updateLesson(editingLesson._id, payload, accessToken);
                setStatusMessage("Lesson updated successfully");
                setEditingLesson(null);
              } else {
                await createLesson(payload, accessToken);
                setStatusMessage("Lesson created successfully");
              }

              await refresh();
              setFilterFormSeed((seed) => seed + 1);
            } catch (error) {
              setStatusMessage(toErrorMessage(error));
            }
          }}
        >
          <LivePinyinSync<LessonValues>
            sourceName="titleZh"
            targetName="titlePinyin"
          />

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
              label="Pinyin"
              className="xl:col-span-4"
            />
            <AudioUrlField<LessonValues>
              name="listeningAudioUrl"
              label="Listening Audio (Lesson-wide)"
              accessToken={accessToken}
              className="xl:col-span-12"
              description="Upload once and reuse in learner Listening exercises for this lesson."
            />
          </div>

          <div className="mt-4">
            <button type="submit" className="admin-button admin-button-primary">
              {editingLesson ? "Update Lesson" : "Create Lesson"}
            </button>
          </div>
        </GenericForm>

        {statusMessage ? (
          <p className={getStatusBannerClass(statusMessage)}>{statusMessage}</p>
        ) : null}
      </AdminCard>

      <AdminCard className="space-y-3">
        <h3 className="text-lg font-bold text-foreground">Existing Lessons</h3>

        {lessons.map((lesson) => (
          <div
            key={lesson._id}
            className="admin-subtle-card flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <strong className="truncate text-base font-bold text-foreground">
                  #{lesson.order} {lesson.titleEn}
                </strong>
                <span className="admin-pill self-start">{lesson.type}</span>
              </div>
              <div className="truncate text-sm text-muted-foreground">
                {lesson.slug}
              </div>
            </div>

            <div className="grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <button
                type="button"
                className="admin-button w-full justify-center sm:w-auto"
                onClick={() => setEditingLesson(lesson)}
              >
                Edit
              </button>
              <button
                type="button"
                className="admin-button w-full justify-center sm:w-auto"
                onClick={async () => {
                  try {
                    await toggleLessonPublish(lesson._id, accessToken);
                    setStatusMessage(
                      lesson.isPublished
                        ? "Lesson unpublished"
                        : "Lesson published",
                    );
                    await refresh();
                  } catch (error) {
                    setStatusMessage(toErrorMessage(error));
                  }
                }}
              >
                {lesson.isPublished ? "Unpublish" : "Publish"}
              </button>
              <button
                type="button"
                className="admin-button w-full justify-center sm:w-auto"
                onClick={async () => {
                  try {
                    await deleteLesson(lesson._id, accessToken);
                    setStatusMessage("Lesson deleted successfully");
                    await refresh();
                  } catch (error) {
                    setStatusMessage(toErrorMessage(error));
                  }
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
