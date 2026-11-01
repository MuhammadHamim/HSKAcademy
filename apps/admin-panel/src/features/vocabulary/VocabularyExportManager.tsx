import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { Download, FileJson, LoaderCircle, X } from "lucide-react";
import type { ICourse, ILesson, IVocabulary } from "@repo/types";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";
import {
  useAdminCoursesFirestoreQuery,
  useAdminLessonsFirestoreQuery,
  useAdminVocabularyFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import {
  exportAdminVocabularyJson,
  type VocabularyExportSelection,
} from "@/features/vocabulary/services/admin-vocabulary-data.service";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";
import { toast } from "sonner";

type VocabularyExportManagerProps = {
  accessToken: string;
};

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 accent-primary"
        aria-label={label}
      />
      <span>{label}</span>
    </label>
  );
}

function courseId(value: string | ICourse): string {
  return typeof value === "string" ? value : value._id;
}

export function VocabularyExportManager({
  accessToken,
}: VocabularyExportManagerProps) {
  const [selectedCourseIds, setSelectedCourseIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedLessonIds, setSelectedLessonIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedVocabularyIds, setSelectedVocabularyIds] = useState<
    Set<string>
  >(new Set());
  const [isExporting, setIsExporting] = useState(false);

  const coursesQuery = useAdminCoursesFirestoreQuery({
    staleTime: ADMIN_COURSES_STALE_TIME_MS,
  });
  const lessonsQuery = useAdminLessonsFirestoreQuery(
    { limit: 3000, sort: "order" },
    { staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS },
  );
  const vocabularyQuery = useAdminVocabularyFirestoreQuery(
    { limit: 3000, sort: "order" },
    { staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS },
  );

  const courses = coursesQuery.data ?? [];
  const lessons = lessonsQuery.data ?? [];
  const vocabularies = vocabularyQuery.data ?? [];
  const lessonsByCourse = useMemo(() => {
    const grouped = new Map<string, ILesson[]>();
    for (const lesson of lessons) {
      const id = courseId(lesson.course);
      const current = grouped.get(id) ?? [];
      current.push(lesson);
      grouped.set(id, current);
    }
    return grouped;
  }, [lessons]);
  const vocabularyByLesson = useMemo(() => {
    const grouped = new Map<string, IVocabulary[]>();
    for (const vocabulary of vocabularies) {
      const current = grouped.get(vocabulary.lesson) ?? [];
      current.push(vocabulary);
      grouped.set(vocabulary.lesson, current);
    }
    return grouped;
  }, [vocabularies]);

  const selectedCount = useMemo(() => {
    return vocabularies.filter(
      (vocabulary) =>
        selectedCourseIds.has(vocabulary.course) ||
        selectedLessonIds.has(vocabulary.lesson) ||
        selectedVocabularyIds.has(vocabulary._id),
    ).length;
  }, [
    selectedCourseIds,
    selectedLessonIds,
    selectedVocabularyIds,
    vocabularies,
  ]);

  const toggle = (
    setter: Dispatch<SetStateAction<Set<string>>>,
    id: string,
  ) => {
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedCourseIds(new Set());
    setSelectedLessonIds(new Set());
    setSelectedVocabularyIds(new Set());
  };

  const handleExport = async () => {
    if (selectedCount === 0) {
      toast.error("Select at least one course, lesson, or vocabulary item.");
      return;
    }

    setIsExporting(true);
    try {
      const selection: VocabularyExportSelection = {
        courseIds: [...selectedCourseIds],
        lessonIds: [...selectedLessonIds],
        vocabularyIds: [...selectedVocabularyIds],
      };
      const items = await exportAdminVocabularyJson(selection, accessToken);
      const blob = new Blob([JSON.stringify(items, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `vocabularies-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${items.length} vocabulary items.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed.");
    } finally {
      setIsExporting(false);
    }
  };

  const isLoading =
    coursesQuery.isLoading ||
    lessonsQuery.isLoading ||
    vocabularyQuery.isLoading;
  const queryError =
    coursesQuery.error ?? lessonsQuery.error ?? vocabularyQuery.error;

  return (
    <PageScaffold
      title="Vocabulary JSON Export"
      description="Choose any combination of courses, lessons, and individual vocabulary items."
      actions={
        <>
          <button
            type="button"
            className="button"
            onClick={clearSelection}
            disabled={selectedCount === 0}
          >
            <X size={15} /> Clear
          </button>
          <button
            type="button"
            className="button primary"
            onClick={handleExport}
            disabled={isExporting || selectedCount === 0}
          >
            {isExporting ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : (
              <Download size={15} />
            )}
            Download JSON ({selectedCount})
          </button>
        </>
      }
    >
      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FileJson size={20} className="text-primary" />
            <div>
              <p className="font-semibold text-foreground">Export scope</p>
              <p className="text-sm text-muted-foreground">
                Course selections include all lessons and vocabulary beneath them.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="button"
            onClick={() => setSelectedCourseIds(new Set(courses.map((course) => course._id)))}
            disabled={isLoading || courses.length === 0}
          >
            Select all courses
          </button>
        </div>

        {queryError ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {queryError.message}
          </p>
        ) : null}
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading curriculum...</p>
        ) : (
          <div className="space-y-4">
            {courses.map((course) => {
              const courseLessons = lessonsByCourse.get(course._id) ?? [];
              return (
                <div
                  key={course._id}
                  className="rounded-md border border-border/60 bg-background/50 p-4 shadow-sm"
                >
                  <Toggle
                    checked={selectedCourseIds.has(course._id)}
                    onChange={() => toggle(setSelectedCourseIds, course._id)}
                    label={`${course.slug} - ${course.titleEn} (HSK ${course.level})`}
                  />
                  <div className="mt-4 space-y-3 border-l border-border/60 pl-4">
                    {courseLessons.map((lesson) => {
                      const lessonVocabulary =
                        vocabularyByLesson.get(lesson._id) ?? [];
                      return (
                        <div key={lesson._id} className="space-y-2">
                          <Toggle
                            checked={
                              selectedCourseIds.has(course._id) ||
                              selectedLessonIds.has(lesson._id)
                            }
                            onChange={() =>
                              toggle(setSelectedLessonIds, lesson._id)
                            }
                            label={`Lesson ${lesson.order}: ${lesson.titleEn}${
                              lesson.hskLevel ? ` (HSK ${lesson.hskLevel})` : ""
                            }`}
                          />
                          <div className="grid gap-2 pl-6 sm:grid-cols-2 lg:grid-cols-3">
                            {lessonVocabulary.map((vocabulary) => (
                              <Toggle
                                key={vocabulary._id}
                                checked={
                                  selectedCourseIds.has(course._id) ||
                                  selectedLessonIds.has(lesson._id) ||
                                  selectedVocabularyIds.has(vocabulary._id)
                                }
                                onChange={() =>
                                  toggle(
                                    setSelectedVocabularyIds,
                                    vocabulary._id,
                                  )
                                }
                                label={`${vocabulary.titleZh} - ${vocabulary.titleEn}`}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AdminCard>
    </PageScaffold>
  );
}
