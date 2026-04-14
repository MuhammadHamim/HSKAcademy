import { useMemo } from "react";
import type { ILesson, IReading } from "@repo/types";
import {
  useAdminCoursesFirestoreQuery,
  useAdminLessonsFirestoreQuery,
  useAdminReadingsFirestoreQuery,
} from "@/features/content/shared/admin-firestore-queries";
import {
  ADMIN_COURSES_STALE_TIME_MS,
  ADMIN_SCOPED_LIST_STALE_TIME_MS,
} from "@/lib/query-stale-times";

type UseCurriculumOptionsParams = {
  accessToken: string;
  selectedCourseId?: string;
  selectedLessonId?: string;
};

export function useCurriculumOptions({
  accessToken: _accessToken,
  selectedCourseId,
  selectedLessonId,
}: UseCurriculumOptionsParams) {
  const coursesQuery = useAdminCoursesFirestoreQuery({
    staleTime: ADMIN_COURSES_STALE_TIME_MS,
  });

  const lessonsQuery = useAdminLessonsFirestoreQuery(
    {
      course: selectedCourseId || undefined,
      sort: "order",
      limit: 200,
    },
    {
      enabled: Boolean(selectedCourseId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const readingsQuery = useAdminReadingsFirestoreQuery(
    {
      course: selectedCourseId || undefined,
      lesson: selectedLessonId || undefined,
      sort: "order",
      limit: 200,
    },
    {
      enabled: Boolean(selectedCourseId && selectedLessonId),
      staleTime: ADMIN_SCOPED_LIST_STALE_TIME_MS,
    },
  );

  const courses = coursesQuery.data ?? [];
  const lessons = lessonsQuery.data ?? [];
  const readings = readingsQuery.data ?? [];

  const courseOptions = useMemo(
    () =>
      courses.map((course) => ({
        value: course._id,
        label: `${course.slug} - ${course.titleEn}`,
      })),
    [courses],
  );

  const lessonOptions = useMemo(
    () =>
      lessons.map((lesson) => ({
        value: lesson._id,
        label: `#${lesson.order} - ${lesson.titleEn}`,
      })),
    [lessons],
  );

  const readingOptions = useMemo(
    () =>
      readings.map((reading) => ({
        value: reading._id,
        label: `#${reading.order} - ${reading.titleEn}`,
      })),
    [readings],
  );

  const selectedCourse = courses.find(
    (course) => course._id === selectedCourseId,
  );
  const selectedLesson = lessons.find(
    (lesson) => lesson._id === selectedLessonId,
  );

  return {
    courses,
    lessons,
    readings,
    selectedCourse,
    selectedLesson,
    courseOptions,
    lessonOptions,
    readingOptions,
    isLoading:
      coursesQuery.isLoading ||
      lessonsQuery.isLoading ||
      readingsQuery.isLoading,
  };
}
