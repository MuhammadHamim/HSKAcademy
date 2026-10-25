import { useEffect, useState } from "react";
import type { ICourse, ILesson, IProgressCourseSummary } from "@repo/types";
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
const ACTIVE_COURSE_KEY = "hsk.learning-feed.active-course.v1";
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

function readPreferredCourseId(learnerId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${ACTIVE_COURSE_KEY}:${learnerId || "guest"}`);
  } catch {
    return null;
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
      // Start learner history and the first course's lesson list together. Previously
      // every dashboard content request waited for all course summaries first.
      const progressPromise = learnerId
        ? Promise.all(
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
      const preferredCourseId = readPreferredCourseId(learnerId);
      const firstCourse = courses.find((item) => item._id === preferredCourseId) ?? courses[0]!;
      const firstLessonsPromise = preloadCourseLessonsBySlug({ courseSlug: firstCourse.slug });
      const firstLessons = await firstLessonsPromise;
      const firstLesson = firstLessons[0];
      if (firstLesson) {
        const [firstVocabulary, firstReadings, firstGrammar, firstExercises, firstPapers] = await Promise.all([
          preloadLessonVocabulary({ lessonId: firstLesson._id }),
          preloadLessonReadings({ lessonId: firstLesson._id }),
          preloadLessonGrammar({ lessonId: firstLesson._id }),
          preloadLessonExercises({ lessonId: firstLesson._id }),
          fetchPublishedTestPapersByCourseId(firstCourse._id).catch(() => []),
        ]);
        useFlashcardReviewStore.getState().hydrateScope(firstCourse._id, firstLesson._id);
        const firstScope = getFlashcardReviewScopeKey(firstCourse._id, firstLesson._id);
        const firstReviews = useFlashcardReviewStore.getState().reviewsByScope[firstScope] ?? {};
        if (!cancelled) setSnapshot({
          course: firstCourse,
          lesson: firstLesson,
          vocabulary: firstVocabulary,
          readings: firstReadings,
          grammar: firstGrammar,
          supplementalCourse: null,
          supplementalLesson: null,
          supplementalVocabulary: null,
          dueVocabularyIds: firstVocabulary.filter((word) => {
            const dueAt = new Date(firstReviews[word._id]?.dueAt ?? "").getTime();
            return !Number.isFinite(dueAt) || dueAt <= Date.now();
          }).map((word) => word._id),
          mistakes: [],
          suggestedExercise: firstExercises[0] ?? null,
          suggestedTestPaper: firstPapers.find((paper) => paper.items.length > 0) ?? null,
          courseAttempts: 0,
          recentCourseAttempts: 0,
          recentCompletedLessons: 0,
          courseAccuracy: null,
          completedLessons: 0,
          totalLessons: firstLessons.length,
          incompleteSections: 6,
        });
      }
      const progressEntries = await progressPromise;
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
      try {
        window.localStorage.setItem(`${ACTIVE_COURSE_KEY}:${learnerId || "guest"}`, course._id);
      } catch {
        // The feed still works when browser storage is disabled.
      }
      const summary = progressByCourse.get(course._id) ?? null;
      const lessons = course._id === firstCourse._id
        ? firstLessons
        : await preloadCourseLessonsBySlug({ courseSlug: course.slug });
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
      const suggestedTestPaper = testPapers.find((paper) => paper.items.length > 0) ?? null;
      const suggestedExercise = exercises[0] ?? null;
      const completedLessons = lessons.filter((item) =>
        summary?.lessons.some(
          (progress) => progress.lesson === item._id && progress.markedCompleteAt,
        ),
      ).length;
      const currentProgress = summary?.lessons.find(
        (progress) => progress.lesson === lesson._id,
      );
      const activeLessons = (summary?.lessons ?? [])
        .filter((item) => item.totalAttempts > 0)
        .sort((left, right) =>
          new Date(right.lastAttemptAt ?? right.updatedAt).getTime() -
          new Date(left.lastAttemptAt ?? left.updatedAt).getTime(),
        )
        .slice(0, 4);

      if (cancelled) return;
      setSnapshot({
        course,
        lesson,
        vocabulary,
        readings,
        grammar,
        supplementalCourse: null,
        supplementalLesson: null,
        supplementalVocabulary: null,
        dueVocabularyIds,
        mistakes: [],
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

      // Exercise-history lookups are useful feed enrichment but aren't needed to
      // paint the first screen. Fetch them after the main lesson cards are visible.
      if (learnerId && activeLessons.length) {
        const activityDetails = await Promise.all(
          activeLessons.map((item) =>
            fetchFirestoreLessonProgressDetail(course._id, item.lesson, learnerId).catch(() => null),
          ),
        );
        const mistakesById = new Map<string, { exerciseId: string; lessonId: string; lastSubmittedAt: string }>();
        for (const detail of activityDetails) {
          for (const attempt of detail?.exercises ?? []) {
            if (attempt.lastResult || mistakesById.has(attempt.exercise)) continue;
            mistakesById.set(attempt.exercise, { exerciseId: attempt.exercise, lessonId: detail!.lesson, lastSubmittedAt: attempt.lastSubmittedAt });
          }
        }
        const recentMistakes = Array.from(mistakesById.values())
          .sort((left, right) => new Date(right.lastSubmittedAt).getTime() - new Date(left.lastSubmittedAt).getTime())
          .slice(0, 3);
        const otherLessonExercises = await Promise.all(
          Array.from(new Set(recentMistakes.map((item) => item.lessonId)))
            .filter((id) => id !== lesson._id)
            .map((id) => preloadLessonExercises({ lessonId: id }).catch(() => [])),
        );
        const exerciseById = new Map([...exercises, ...otherLessonExercises.flat()].map((item) => [item._id, item]));
        const lessonById = new Map(lessons.map((item) => [item._id, item]));
        const mistakes = recentMistakes.flatMap((item) => {
          const exercise = exerciseById.get(item.exerciseId);
          const mistakeLesson = lessonById.get(item.lessonId);
          return exercise && mistakeLesson ? [{ exercise, lesson: mistakeLesson }] : [];
        });
        if (!cancelled) {
          setSnapshot((current) => current ? {
            ...current,
            mistakes,
            suggestedExercise: exercises.find((exercise) => !mistakes.some((mistake) => mistake.exercise._id === exercise._id)) ?? null,
          } : current);
        }
      }

      const supplementalCourse = courses
        .filter((item) => item._id !== course._id)
        .sort((left, right) => {
          const desiredLevel = course.level > 1 ? course.level - 1 : course.level + 1;
          return Math.abs(left.level - desiredLevel) - Math.abs(right.level - desiredLevel);
        })[0];
      if (supplementalCourse) {
        void preloadCourseLessonsBySlug({ courseSlug: supplementalCourse.slug })
          .then(async (items) => {
            const nextLesson = items[0];
            if (!nextLesson) return;
            const words = await preloadLessonVocabulary({ lessonId: nextLesson._id });
            if (!cancelled) {
              setSnapshot((current) => current ? {
                ...current,
                supplementalCourse,
                supplementalLesson: nextLesson,
                supplementalVocabulary: words[0] ?? null,
              } : current);
            }
          })
          .catch(() => undefined);
      }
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
