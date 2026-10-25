import { useEffect, useState } from "react";
import type { ICourse, ILesson, IProgressCourseSummary, IVocabulary } from "@repo/types";
import { preloadCourseLessonsBySlug } from "@/features/course/queries/firestore-course.queries";
import {
  preloadLessonExercises,
  preloadLessonGrammar,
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
const RECENT_ACTIVITY_WINDOW_MS = 30 * 24 * 60 * 60 * 1_000;

function getCourseActivityScore(summary: IProgressCourseSummary | null | undefined): number {
  if (!summary) return 0;
  const now = Date.now();
  return summary.lessons.reduce((score, item) => {
    if (item.totalAttempts < 1) return score;
    const lastActivityAt = item.lastAttemptAt ?? item.updatedAt;
    const ageMs = Math.max(0, now - new Date(lastActivityAt).getTime());
    return score + item.totalAttempts * Math.exp(-ageMs / RECENT_ACTIVITY_WINDOW_MS);
  }, 0);
}

function getRecentAttemptCount(summary: IProgressCourseSummary | null): number {
  if (!summary) return 0;
  const cutoff = Date.now() - RECENT_ACTIVITY_WINDOW_MS;
  return summary.lessons.reduce((total, item) => {
    const lastActivityAt = new Date(item.lastAttemptAt ?? "").getTime();
    return lastActivityAt >= cutoff ? total + item.totalAttempts : total;
  }, 0);
}

function getRecentCompletedLessonCount(
  summary: IProgressCourseSummary | null,
): number {
  if (!summary) return 0;
  const cutoff = Date.now() - RECENT_ACTIVITY_WINDOW_MS;
  return summary.lessons.filter((item) => {
    const completedAt = new Date(item.markedCompleteAt ?? "").getTime();
    return completedAt >= cutoff;
  }).length;
}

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
            const activityDifference = getCourseActivityScore(rightProgress) - getCourseActivityScore(leftProgress);
            if (Math.abs(activityDifference) > 0.01) return activityDifference;
            return (rightProgress?.updatedAt ?? "").localeCompare(leftProgress?.updatedAt ?? "");
          })[0] ?? courses[0]!;
      const summary = progressByCourse.get(course._id) ?? null;
      const lessons = await preloadCourseLessonsBySlug({
        courseSlug: course.slug,
      });
      if (lessons.length === 0) throw new Error("No published lessons available.");

      const lessonIndex = chooseLessonIndex(lessons, summary);
      const lesson = lessons[lessonIndex]!;
      const [vocabulary, readings, grammar, exercises, testPapers] = await Promise.all([
        preloadLessonVocabulary({ lessonId: lesson._id }),
        preloadLessonReadings({ lessonId: lesson._id }),
        preloadLessonGrammar({ lessonId: lesson._id }),
        preloadLessonExercises({ lessonId: lesson._id }),
        fetchPublishedTestPapersByCourseId(course._id).catch(() => []),
      ]);

      const activeLessons = (summary?.lessons ?? [])
        .filter((item) => item.totalAttempts > 0)
        .sort(
          (left, right) =>
            new Date(right.lastAttemptAt ?? right.updatedAt).getTime() -
            new Date(left.lastAttemptAt ?? left.updatedAt).getTime(),
        )
        .slice(0, 4);
      const activityDetails = learnerId
        ? await Promise.all(
            activeLessons.map((item) =>
              fetchFirestoreLessonProgressDetail(course._id, item.lesson, learnerId).catch(
                () => null,
              ),
            ),
          )
        : [];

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
      const dueVocabularyIds = vocabulary
        .filter((item) => {
          const review = reviews[item._id];
          const dueAt = review ? new Date(review.dueAt).getTime() : Number.NaN;
          return !review || !Number.isFinite(dueAt) || dueAt <= now;
        })
        .map((item) => item._id);
      const mistakesById = new Map<
        string,
        { exerciseId: string; lessonId: string; lastSubmittedAt: string }
      >();
      for (const detail of activityDetails) {
        for (const attempt of detail?.exercises ?? []) {
          if (attempt.lastResult || mistakesById.has(attempt.exercise)) continue;
          mistakesById.set(attempt.exercise, {
            exerciseId: attempt.exercise,
            lessonId: detail!.lesson,
            lastSubmittedAt: attempt.lastSubmittedAt,
          });
        }
      }
      const recentMistakes = Array.from(mistakesById.values())
        .sort(
          (left, right) =>
            new Date(right.lastSubmittedAt).getTime() -
            new Date(left.lastSubmittedAt).getTime(),
        )
        .slice(0, 3);
      const mistakeLessonIds = Array.from(
        new Set(recentMistakes.map((item) => item.lessonId)),
      ).filter((id) => id !== lesson._id);
      const otherLessonExercises = await Promise.all(
        mistakeLessonIds.map((id) => preloadLessonExercises({ lessonId: id }).catch(() => [])),
      );
      const exerciseById = new Map(
        [...exercises, ...otherLessonExercises.flat()].map((item) => [item._id, item]),
      );
      const lessonById = new Map(lessons.map((item) => [item._id, item]));
      const mistakes = recentMistakes.flatMap((item) => {
        const exercise = exerciseById.get(item.exerciseId);
        const mistakeLesson = lessonById.get(item.lessonId);
        return exercise && mistakeLesson ? [{ exercise, lesson: mistakeLesson }] : [];
      });
      const suggestedTestPaper = testPapers.find((paper) => paper.items.length > 0) ?? null;
      const suggestedExercise = exercises.find(
        (exercise) => !mistakes.some((mistake) => mistake.exercise._id === exercise._id),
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
        grammar,
        supplementalCourse,
        supplementalLesson,
        supplementalVocabulary,
        dueVocabularyIds,
        mistakes,
        suggestedExercise,
        suggestedTestPaper,
        courseAttempts: summary?.lessons.reduce(
          (total, item) => total + item.totalAttempts,
          0,
        ) ?? 0,
        recentCourseAttempts: getRecentAttemptCount(summary),
        recentCompletedLessons: getRecentCompletedLessonCount(summary),
        courseAccuracy: summary && summary.lessons.reduce(
          (total, item) => total + item.totalAttempts,
          0,
        ) > 0
          ? Math.round(
              (summary.lessons.reduce((total, item) => total + item.totalCorrectAttempts, 0) /
                summary.lessons.reduce((total, item) => total + item.totalAttempts, 0)) *
                100,
            )
          : null,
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
