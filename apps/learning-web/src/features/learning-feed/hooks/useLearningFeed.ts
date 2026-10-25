import { useEffect, useState } from "react";
import type { ICourse, ILesson, IProgressCourseSummary, IVocabulary } from "@repo/types";
import { preloadCourseLessonsBySlug } from "@/features/course/queries/firestore-course.queries";
import {
  preloadLessonExercises,
  preloadLessonReadings,
  preloadLessonVocabulary,
} from "@/features/lesson/queries/firestore-lesson-content.queries";
import {
  fetchFirestoreCourseProgressSummary,
  fetchFirestoreLessonProgressDetail,
} from "@/features/progress/services/firestore-progress.service";
import { fetchPublishedTestPapersByCourseId } from "@/features/test-papers/services/firestore-test-paper.service";
import {
  getFlashcardReviewScopeKey,
  useFlashcardReviewStore,
} from "@/stores/flashcardReview.store";
import type { LearningFeedSnapshot } from "../types";

const SAVED_WORDS_KEY = "hsk.learning-feed.saved-words.v1";

function readSavedWordIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(SAVED_WORDS_KEY) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function chooseLessonIndex(
  lessons: Awaited<ReturnType<typeof preloadCourseLessonsBySlug>>,
  summary: IProgressCourseSummary | null,
): number {
  if (summary?.lastVisitedLesson) {
    const lastVisitedIndex = lessons.findIndex(
      (lesson) => lesson._id === summary.lastVisitedLesson,
    );
    if (lastVisitedIndex >= 0) return lastVisitedIndex;
  }

  const firstIncompleteIndex = lessons.findIndex((lesson) => {
    const progress = summary?.lessons.find((item) => item.lesson === lesson._id);
    return !progress?.markedCompleteAt;
  });
  return firstIncompleteIndex >= 0 ? firstIncompleteIndex : 0;
}

export function useLearningFeed(courses: ICourse[], learnerId: string) {
  const [snapshot, setSnapshot] = useState<LearningFeedSnapshot | null>(null);
  const [savedWordIds, setSavedWordIds] = useState<string[]>(readSavedWordIds);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (courses.length === 0) {
      setSnapshot(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(false);

    const load = async () => {
      const progressEntries = learnerId
        ? await Promise.all(
            courses.map(async (course) => {
              try {
                return [
                  course._id,
                  await fetchFirestoreCourseProgressSummary(course._id, learnerId),
                ] as const;
              } catch {
                return [course._id, null] as const;
              }
            }),
          )
        : [];
      const progressByCourse = new Map(progressEntries);
      const course =
        [...courses]
          .filter((item) => Boolean(progressByCourse.get(item._id)))
          .sort((left, right) => {
            const leftProgress = progressByCourse.get(left._id);
            const rightProgress = progressByCourse.get(right._id);
            const attempts = (summary: IProgressCourseSummary | null | undefined) =>
              summary?.lessons.reduce((total, lesson) => total + lesson.totalAttempts, 0) ?? 0;
            const attemptDifference = attempts(rightProgress) - attempts(leftProgress);
            if (attemptDifference !== 0) return attemptDifference;
            return (rightProgress?.updatedAt ?? "").localeCompare(leftProgress?.updatedAt ?? "");
          })[0] ?? courses[0]!;
      const summary = progressByCourse.get(course._id) ?? null;
      const lessons = await preloadCourseLessonsBySlug({
        courseSlug: course.slug,
      });
      if (lessons.length === 0) throw new Error("No published lessons available.");

      const lessonIndex = chooseLessonIndex(lessons, summary);
      const lesson = lessons[lessonIndex]!;
      const [vocabulary, readings, exercises, lessonProgress, testPapers] = await Promise.all([
        preloadLessonVocabulary({ lessonId: lesson._id }),
        preloadLessonReadings({ lessonId: lesson._id }),
        preloadLessonExercises({ lessonId: lesson._id }),
        learnerId
          ? fetchFirestoreLessonProgressDetail(course._id, lesson._id, learnerId).catch(
              () => null,
            )
          : Promise.resolve(null),
        fetchPublishedTestPapersByCourseId(course._id).catch(() => []),
      ]);

      const supplementalCourse = courses
        .filter((item) => item._id !== course._id)
        .sort((left, right) => {
          const leftDistance = Math.abs(left.level - (course.level > 1 ? course.level - 1 : course.level + 1));
          const rightDistance = Math.abs(right.level - (course.level > 1 ? course.level - 1 : course.level + 1));
          return leftDistance - rightDistance;
        })[0] ?? null;
      let supplementalLesson: ILesson | null = null;
      let supplementalVocabulary: IVocabulary | null = null;
      if (supplementalCourse) {
        try {
          const supplementalLessons = await preloadCourseLessonsBySlug({
            courseSlug: supplementalCourse.slug,
          });
          supplementalLesson = supplementalLessons[0] ?? null;
          if (supplementalLesson) {
            const supplementalWords = await preloadLessonVocabulary({
              lessonId: supplementalLesson._id,
            });
            supplementalVocabulary = supplementalWords[0] ?? null;
          }
        } catch {
          supplementalLesson = null;
          supplementalVocabulary = null;
        }
      }

      const reviewScope = getFlashcardReviewScopeKey(course._id, lesson._id);
      useFlashcardReviewStore.getState().hydrateScope(course._id, lesson._id);
      const reviews =
        useFlashcardReviewStore.getState().reviewsByScope[reviewScope] ?? {};
      const now = Date.now();
      const vocabularyById = new Map(vocabulary.map((item) => [item._id, item]));
      const dueVocabularyIds = Object.entries(reviews)
        .filter(([, review]) => new Date(review.dueAt).getTime() <= now)
        .map(([id]) => id)
        .filter((id) => vocabularyById.has(id));
      const missedExerciseId = lessonProgress?.exercises
        .filter((item) => !item.lastResult)
        .sort(
          (left, right) =>
            new Date(right.lastSubmittedAt).getTime() -
            new Date(left.lastSubmittedAt).getTime(),
        )[0]?.exercise;
      const missedExercise = exercises.find(
        (exercise) => exercise._id === missedExerciseId,
      ) ?? null;
      const suggestedTestPaper = testPapers.find((paper) => paper.items.length > 0) ?? null;
      const suggestedExercise = exercises.find(
        (exercise) => exercise._id !== missedExercise?._id,
      ) ?? null;
      const completedLessons = lessons.filter((item) =>
        summary?.lessons.some(
          (progress) => progress.lesson === item._id && progress.markedCompleteAt,
        ),
      ).length;
      const currentProgress = summary?.lessons.find(
        (progress) => progress.lesson === lesson._id,
      );

      if (cancelled) return;
      setSnapshot({
        course,
        lesson,
        vocabulary,
        readings,
        supplementalCourse,
        supplementalLesson,
        supplementalVocabulary,
        dueVocabularyIds,
        missedExercise,
        suggestedExercise,
        suggestedTestPaper,
        courseAttempts: summary?.lessons.reduce(
          (total, item) => total + item.totalAttempts,
          0,
        ) ?? 0,
        completedLessons,
        totalLessons: lessons.length,
        incompleteSections: Math.max(
          0,
          (currentProgress?.totalTabs ?? 6) - (currentProgress?.completedCount ?? 0),
        ),
      });
    };

    void load()
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [courses, learnerId]);

  const toggleSavedWord = (wordId: string) => {
    setSavedWordIds((current) => {
      const next = current.includes(wordId)
        ? current.filter((id) => id !== wordId)
        : [...current, wordId];
      window.localStorage.setItem(SAVED_WORDS_KEY, JSON.stringify(next));
      return next;
    });
  };

  return { snapshot, savedWordIds, toggleSavedWord, isLoading, error };
}
