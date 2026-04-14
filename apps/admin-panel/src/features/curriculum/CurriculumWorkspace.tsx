import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import type {
  IAdminExercise,
  IGrammar,
  ILesson,
  IReading,
  ImportContentType,
  IVocabulary,
} from "@repo/types";
import { Link } from "react-router";
import { toast } from "sonner";
import { PageScaffold } from "@/components/admin/PageScaffold";
import {
  useAdminCoursesFirestoreQuery,
  useAdminExercisesFirestoreQuery,
  useAdminGrammarFirestoreQuery,
  useAdminLessonsFirestoreQuery,
  useAdminReadingsFirestoreQuery,
  useAdminVocabularyFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import {
  sanitizeAdminContentPayload,
  toErrorMessage,
} from "@/features/content/shared/helpers";
import {
  createAdminExerciseData,
  deleteAdminExerciseData,
} from "@/features/exercises/services/admin-exercise-data.service";
import {
  createAdminGrammarData,
  deleteAdminGrammarData,
} from "@/features/grammar/services/admin-grammar-data.service";
import {
  toggleAdminLessonPublishData,
} from "@/features/lessons/services/admin-lesson-data.service";
import {
  createAdminReadingData,
  deleteAdminReadingData,
} from "@/features/readings/services/admin-reading-data.service";
import {
  createAdminVocabularyData,
  deleteAdminVocabularyData,
} from "@/features/vocabulary/services/admin-vocabulary-data.service";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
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
  const [pendingItemAction, setPendingItemAction] =
    useState<PendingItemAction | null>(null);
  const [isSubmittingItemAction, setIsSubmittingItemAction] = useState(false);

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

  const courses = coursesQuery.data ?? [];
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

  const readingsQuery = useAdminReadingsFirestoreQuery(
    {
      lesson: scopeLessonId || undefined,
      sort: "order",
      limit: 500,
    },
    {
      enabled: Boolean(scopeLessonId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const vocabularyQuery = useAdminVocabularyFirestoreQuery(
    {
      lesson: scopeLessonId || undefined,
      sort: "order",
      limit: 500,
    },
    {
      enabled: Boolean(scopeLessonId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const grammarQuery = useAdminGrammarFirestoreQuery(
    {
      lesson: scopeLessonId || undefined,
      sort: "order",
      limit: 500,
    },
    {
      enabled: Boolean(scopeLessonId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const exercisesQuery = useAdminExercisesFirestoreQuery(
    {
      lesson: scopeLessonId || undefined,
      sort: "order",
      limit: 500,
    },
    {
      enabled: Boolean(scopeLessonId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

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
        if (config.contentType === "reading") {
          await deleteAdminReadingData(pendingItemAction.itemId, accessToken);
        } else if (config.contentType === "vocabulary") {
          await deleteAdminVocabularyData(pendingItemAction.itemId, accessToken);
        } else if (config.contentType === "grammar") {
          await deleteAdminGrammarData(pendingItemAction.itemId, accessToken);
        } else {
          await deleteAdminExerciseData(pendingItemAction.itemId, accessToken);
        }
        toast.success(`${pendingItemAction.itemLabel} deleted`, {
          description: `${pendingItemAction.itemLabel} deleted successfully.`,
        });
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

        if (config.contentType === "reading") {
          await createAdminReadingData(
            duplicatePayload as Partial<IReading>,
            accessToken,
          );
        } else if (config.contentType === "vocabulary") {
          await createAdminVocabularyData(
            duplicatePayload as Partial<IVocabulary>,
            accessToken,
          );
        } else if (config.contentType === "grammar") {
          await createAdminGrammarData(
            duplicatePayload as Partial<IGrammar>,
            accessToken,
          );
        } else {
          await createAdminExerciseData(
            duplicatePayload as Partial<IAdminExercise>,
            accessToken,
          );
        }
        toast.success(`${pendingItemAction.itemLabel} duplicated`, {
          description: `${pendingItemAction.itemLabel} duplicated successfully at order ${maxOrder + 1}.`,
        });
      }

      await queryClient.invalidateQueries({
        queryKey: ["admin", config.adminResource],
      });

      setPendingItemAction(null);
    } catch (error) {
      toast.error("Curriculum action failed", {
        description: toErrorMessage(error),
      });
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
                await toggleAdminLessonPublishData(
                  selectedLesson._id,
                  accessToken,
                );
                await queryClient.invalidateQueries({
                  queryKey: ["admin", "lessons"],
                });
                toast.success(
                  selectedLesson.isPublished
                    ? "Lesson unpublished"
                    : "Lesson published",
                  {
                    description: selectedLesson.isPublished
                      ? "Lesson unpublished from Curriculum Workspace."
                      : "Lesson published from Curriculum Workspace.",
                  },
                );
              } catch (error) {
                toast.error("Publish update failed", {
                  description: toErrorMessage(error),
                });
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
              toast.error("Lesson selection required", {
                description: "Select a lesson before running content actions.",
              });
              return;
            }

            setPendingItemAction(args);
          }}
        />
      </div>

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

