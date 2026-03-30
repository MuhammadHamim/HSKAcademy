import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAdminContent,
  deleteAdminContent,
  fetchCourses,
  hskQueryKeys,
  listAdminContent,
  toggleLessonPublish,
  useAdminListQuery,
} from "@repo/queries";
import type {
  IAdminExercise,
  ICourse,
  IGrammar,
  ILesson,
  IReading,
  ImportContentType,
  IVocabulary,
} from "@repo/types";
import { Link } from "react-router";
import { PageScaffold } from "@/components/admin/PageScaffold";
import {
  getStatusBannerClass,
  sanitizeAdminContentPayload,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import { CourseLessonTree } from "@/features/curriculum/components/CourseLessonTree";
import {
  CurriculumItemAction,
  CurriculumSectionId,
  LessonContentOverview,
} from "@/features/curriculum/components/LessonContentOverview";
import { useCurriculumScopeStore } from "@/stores/curriculum-scope-store";

type CurriculumWorkspaceProps = {
  accessToken: string;
};

type PendingItemAction = {
  sectionId: CurriculumSectionId;
  action: CurriculumItemAction;
  itemId: string;
  itemLabel: string;
};

type CurriculumItemRecord = {
  _id: string;
  order?: number;
} & Record<string, unknown>;

const CURRICULUM_SECTION_CONFIG: Record<
  CurriculumSectionId,
  {
    contentType: ImportContentType;
    adminResource: string;
  }
> = {
  readings: {
    contentType: "reading",
    adminResource: "readings",
  },
  vocabulary: {
    contentType: "vocabulary",
    adminResource: "vocabulary",
  },
  grammar: {
    contentType: "grammar",
    adminResource: "grammar",
  },
  exercises: {
    contentType: "exercises",
    adminResource: "exercises",
  },
};

export function CurriculumWorkspace({ accessToken }: CurriculumWorkspaceProps) {
  const queryClient = useQueryClient();
  const scopeCourseId = useCurriculumScopeStore((state) => state.courseId);
  const scopeLessonId = useCurriculumScopeStore((state) => state.lessonId);
  const setScopeCourseId = useCurriculumScopeStore((state) => state.setCourse);
  const setScopeLessonId = useCurriculumScopeStore((state) => state.setLesson);
  const clearScope = useCurriculumScopeStore((state) => state.clearScope);
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingItemAction, setPendingItemAction] =
    useState<PendingItemAction | null>(null);
  const [isSubmittingItemAction, setIsSubmittingItemAction] = useState(false);

  const coursesQuery = useQuery({
    queryKey: hskQueryKeys.courses,
    queryFn: () => fetchCourses({ sort: "order" }),
  });

  const lessonsQuery = useAdminListQuery<ILesson[]>("lessons", accessToken, {
    course: scopeCourseId || undefined,
    sort: "order",
    limit: 300,
  });

  const courses = (coursesQuery.data ?? []) as ICourse[];
  const lessons = scopeCourseId ? (lessonsQuery.data ?? []) : [];

  const selectedCourse = useMemo(
    () => courses.find((course) => course._id === scopeCourseId),
    [courses, scopeCourseId],
  );

  const selectedLesson = useMemo(
    () => lessons.find((lesson) => lesson._id === scopeLessonId),
    [lessons, scopeLessonId],
  );

  useEffect(() => {
    if (!scopeCourseId || courses.length === 0) {
      return;
    }

    const hasCourse = courses.some((course) => course._id === scopeCourseId);
    if (!hasCourse) {
      clearScope();
    }
  }, [clearScope, courses, scopeCourseId]);

  useEffect(() => {
    if (!scopeLessonId || !scopeCourseId || lessonsQuery.isLoading) {
      return;
    }

    const hasLesson = lessons.some((lesson) => lesson._id === scopeLessonId);
    if (!hasLesson) {
      setScopeLessonId("");
    }
  }, [
    lessons,
    lessonsQuery.isLoading,
    scopeCourseId,
    scopeLessonId,
    setScopeLessonId,
  ]);

  const readingsQuery = useQuery({
    queryKey: ["curriculum-content", "readings", scopeLessonId],
    queryFn: () =>
      listAdminContent<IReading[]>("reading", accessToken, {
        lesson: scopeLessonId,
        sort: "order",
        limit: 500,
      }),
    enabled: Boolean(accessToken && scopeLessonId),
  });

  const vocabularyQuery = useQuery({
    queryKey: ["curriculum-content", "vocabulary", scopeLessonId],
    queryFn: () =>
      listAdminContent<IVocabulary[]>("vocabulary", accessToken, {
        lesson: scopeLessonId,
        sort: "order",
        limit: 500,
      }),
    enabled: Boolean(accessToken && scopeLessonId),
  });

  const grammarQuery = useQuery({
    queryKey: ["curriculum-content", "grammar", scopeLessonId],
    queryFn: () =>
      listAdminContent<IGrammar[]>("grammar", accessToken, {
        lesson: scopeLessonId,
        sort: "order",
        limit: 500,
      }),
    enabled: Boolean(accessToken && scopeLessonId),
  });

  const exercisesQuery = useQuery({
    queryKey: ["curriculum-content", "exercises", scopeLessonId],
    queryFn: () =>
      listAdminContent<IAdminExercise[]>("exercises", accessToken, {
        lesson: scopeLessonId,
        sort: "order",
        limit: 500,
      }),
    enabled: Boolean(accessToken && scopeLessonId),
  });

  const isContentLoading =
    readingsQuery.isLoading ||
    vocabularyQuery.isLoading ||
    grammarQuery.isLoading ||
    exercisesQuery.isLoading;

  const readings = readingsQuery.data ?? [];
  const vocabulary = vocabularyQuery.data ?? [];
  const grammar = grammarQuery.data ?? [];
  const exercises = exercisesQuery.data ?? [];

  function getSectionItems(
    sectionId: CurriculumSectionId,
  ): CurriculumItemRecord[] {
    if (sectionId === "readings") {
      return readings as unknown as CurriculumItemRecord[];
    }

    if (sectionId === "vocabulary") {
      return vocabulary as unknown as CurriculumItemRecord[];
    }

    if (sectionId === "grammar") {
      return grammar as unknown as CurriculumItemRecord[];
    }

    return exercises as unknown as CurriculumItemRecord[];
  }

  async function runPendingItemAction() {
    if (!pendingItemAction || !scopeLessonId) {
      return;
    }

    const config = CURRICULUM_SECTION_CONFIG[pendingItemAction.sectionId];
    if (!config) {
      return;
    }

    try {
      setIsSubmittingItemAction(true);

      if (pendingItemAction.action === "delete") {
        await deleteAdminContent(
          config.contentType,
          pendingItemAction.itemId,
          accessToken,
        );
        setStatusMessage(
          `${pendingItemAction.itemLabel} deleted successfully.`,
        );
      } else {
        const sectionItems = getSectionItems(pendingItemAction.sectionId);
        const sourceItem = sectionItems.find(
          (item) => item._id === pendingItemAction.itemId,
        );

        if (!sourceItem) {
          throw new Error(
            "Unable to duplicate because source item was not found.",
          );
        }

        const maxOrder = sectionItems.reduce((max, item) => {
          const itemOrder =
            typeof item.order === "number" && Number.isFinite(item.order)
              ? item.order
              : 0;
          return Math.max(max, itemOrder);
        }, 0);

        const duplicatePayload = {
          ...sanitizeAdminContentPayload(sourceItem),
          order: maxOrder + 1,
        };

        await createAdminContent(
          config.contentType,
          duplicatePayload,
          accessToken,
        );
        setStatusMessage(
          `${pendingItemAction.itemLabel} duplicated successfully at order ${maxOrder + 1}.`,
        );
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [
            "curriculum-content",
            pendingItemAction.sectionId,
            scopeLessonId,
          ],
        }),
        queryClient.invalidateQueries({
          queryKey: ["admin", config.adminResource],
        }),
      ]);

      setPendingItemAction(null);
    } catch (error) {
      setStatusMessage(toErrorMessage(error));
    } finally {
      setIsSubmittingItemAction(false);
    }
  }

  const publishActionLabel = selectedLesson?.isPublished
    ? "Unpublish Lesson"
    : "Publish Lesson";

  return (
    <PageScaffold
      title="Curriculum Workspace"
      description="Manage content with an organized course-to-lesson hierarchy and lesson-level visibility across all content types."
      actions={
        <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 md:w-auto lg:flex lg:flex-wrap lg:items-center">
          <Link
            to="/courses"
            className="admin-button w-full justify-center whitespace-nowrap sm:w-auto"
          >
            Add Course
          </Link>
          <Link
            to="/lessons"
            className="admin-button w-full justify-center whitespace-nowrap sm:w-auto"
          >
            Add Lesson
          </Link>
          <button
            type="button"
            className="admin-button w-full justify-center whitespace-nowrap sm:w-auto"
            disabled={!selectedLesson || isSubmittingItemAction}
            onClick={async () => {
              if (!selectedLesson) {
                return;
              }

              try {
                await toggleLessonPublish(selectedLesson._id, accessToken);
                await queryClient.invalidateQueries({
                  queryKey: ["admin", "lessons"],
                });
                setStatusMessage(
                  selectedLesson.isPublished
                    ? "Lesson unpublished from Curriculum Workspace."
                    : "Lesson published from Curriculum Workspace.",
                );
              } catch (error) {
                setStatusMessage(toErrorMessage(error));
              }
            }}
          >
            {publishActionLabel}
          </button>
          <button
            type="button"
            className="admin-button w-full justify-center whitespace-nowrap sm:w-auto"
            onClick={clearScope}
          >
            Reset Scope
          </button>
        </div>
      }
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]">
        <CourseLessonTree
          courses={courses}
          lessons={lessons}
          selectedCourseId={scopeCourseId}
          selectedLessonId={scopeLessonId}
          onSelectCourse={setScopeCourseId}
          onSelectLesson={setScopeLessonId}
        />

        <LessonContentOverview
          selectedCourse={selectedCourse}
          selectedLesson={selectedLesson}
          readings={readings}
          vocabulary={vocabulary}
          grammar={grammar}
          exercises={exercises}
          isLoading={isContentLoading}
          actionsDisabled={isSubmittingItemAction}
          onRequestItemAction={(args) => {
            if (!scopeLessonId) {
              setStatusMessage(
                "Select a lesson before running content actions.",
              );
              return;
            }

            setPendingItemAction(args);
          }}
        />
      </div>

      {statusMessage ? (
        <p className={getStatusBannerClass(statusMessage)}>{statusMessage}</p>
      ) : null}

      {pendingItemAction ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-md border border-border/70 bg-card p-5 shadow-xl">
            <h4 className="text-lg font-bold text-foreground">
              Confirm Action
            </h4>
            <p className="mt-2 text-sm text-muted-foreground">
              {pendingItemAction.action === "delete"
                ? `Delete ${pendingItemAction.itemLabel}? This action cannot be undone.`
                : `Duplicate ${pendingItemAction.itemLabel}? A new copy will be appended at the end of the lesson order.`}
            </p>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="admin-button"
                disabled={isSubmittingItemAction}
                onClick={() => setPendingItemAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`admin-button ${
                  pendingItemAction.action === "delete"
                    ? "border-destructive/30 text-destructive hover:bg-destructive/10"
                    : "admin-button-primary"
                }`}
                disabled={isSubmittingItemAction}
                onClick={runPendingItemAction}
              >
                {isSubmittingItemAction
                  ? "Processing..."
                  : pendingItemAction.action === "delete"
                    ? "Confirm Delete"
                    : "Confirm Duplicate"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </PageScaffold>
  );
}
