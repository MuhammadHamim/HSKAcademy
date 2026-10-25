import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpenText, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { PageSkeleton } from "@/components/loading/PageSkeleton";
import { usePublishedCoursesQuery } from "@/features/course/queries/firestore-course.queries";
import { CourseGrid } from "@/features/course/components/CourseGrid";
import { useLearningFeed } from "@/features/learning-feed/hooks/useLearningFeed";
import { StudyQueuePanel } from "@/features/learning-feed/components/StudyQueuePanel";
import { VocabularyPost } from "@/features/learning-feed/components/VocabularyPost";
import { ReadingPost } from "@/features/learning-feed/components/ReadingPost";
import { ExerciseReviewPost } from "@/features/learning-feed/components/ExerciseReviewPost";
import { PracticeSuggestionPost } from "@/features/learning-feed/components/PracticeSuggestionPost";
import { isAccessTokenActive, useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";

const EMPTY_COURSES: never[] = [];

export default function HomePage() {
  const {
    data: courses = EMPTY_COURSES,
    isPending,
    isError,
  } = usePublishedCoursesQuery({ staleTimeMs: CATALOG_QUERY_STALE_TIME_MS });
  const token = useLearnerAuthStore((state) => state.accessToken.trim());
  const learner = useLearnerAuthStore((state) => state.user);
  const learnerId = isAccessTokenActive(token) ? learner?._id ?? "" : "";
  const { snapshot, savedWordIds, toggleSavedWord, isLoading, error } = useLearningFeed(
    courses,
    learnerId,
  );
  const [feedMode, setFeedMode] = useState<"for-you" | "quick">("for-you");
  const [dismissedDueIds, setDismissedDueIds] = useState<string[]>([]);

  useEffect(() => setDismissedDueIds([]), [snapshot?.lesson._id]);

  const dueWords = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.dueVocabularyIds
      .filter((id) => !dismissedDueIds.includes(id))
      .map((id) => snapshot.vocabulary.find((word) => word._id === id))
      .filter((word): word is NonNullable<typeof word> => Boolean(word));
  }, [dismissedDueIds, snapshot]);
  const savedWordsInLesson = snapshot
    ? snapshot.vocabulary.filter((word) => savedWordIds.includes(word._id))
    : [];
  const remainingWords = snapshot
    ? snapshot.vocabulary.filter(
        (word) =>
          !dueWords.some((dueWord) => dueWord._id === word._id) &&
          !savedWordsInLesson.some((savedWord) => savedWord._id === word._id),
      )
    : [];
  const focusedWords = snapshot
    ? [...dueWords, ...savedWordsInLesson, ...remainingWords].slice(
        0,
        feedMode === "quick" ? 1 : 2,
      )
    : [];
  const currentLessonUrl = snapshot
    ? `/course/${snapshot.course.slug}/lesson/${snapshot.lesson.order}`
    : "/courses";
  const shouldRecommendTest = Boolean(
    snapshot?.suggestedTestPaper &&
      (snapshot.courseAttempts >= 5 || snapshot.completedLessons > 0),
  );

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-border bg-card px-5 py-5 shadow-sm sm:px-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Your Chinese learning feed</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-foreground sm:text-4xl">Learn a little. Use it today.</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Short, interactive posts made from your HSK lessons, review cards, and practice history.</p>
        </div>
        <Link to="/courses" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground transition hover:bg-muted">
          Browse HSK tracks <ArrowRight size={15} aria-hidden />
        </Link>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <main className="mx-auto grid w-full max-w-3xl content-start gap-4">
          <nav aria-label="Learning feed filters" className="flex gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm">
            <button type="button" onClick={() => setFeedMode("for-you")} aria-pressed={feedMode === "for-you"} className="min-h-10 flex-1 rounded-xl px-4 text-sm font-bold text-muted-foreground transition hover:bg-muted aria-pressed:bg-emerald-700 aria-pressed:text-white">For you</button>
            <button type="button" onClick={() => setFeedMode("quick")} aria-pressed={feedMode === "quick"} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-muted-foreground transition hover:bg-muted aria-pressed:bg-emerald-700 aria-pressed:text-white"><Sparkles size={15} aria-hidden /> Quick practice</button>
          </nav>

          {isPending || (courses.length > 0 && isLoading && !snapshot) ? <PageSkeleton compact variant="courses" /> : null}
          {isError && courses.length === 0 ? <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Could not load learning content. Please refresh the page.</p> : null}
          {error && !snapshot ? <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">We couldn’t prepare your feed. Open your course library to keep learning.</p> : null}

          {snapshot ? (
            <>
              <section className="rounded-2xl border border-emerald-900/10 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 dark:from-emerald-950/25 dark:to-teal-950/20">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">Today’s learning path</p>
                <p className="mt-1 text-sm text-foreground"><strong>{snapshot.course.titleEn}</strong> · Lesson {snapshot.lesson.order}: {snapshot.lesson.titleEn}</p>
              </section>

              {focusedWords.map((word, index) => (
                <VocabularyPost
                  key={`${word._id}-${index}`}
                  cardKey={`${word._id}-${index}`}
                  course={snapshot.course}
                  lesson={snapshot.lesson}
                  word={word}
                  isDue={dueWords.some((dueWord) => dueWord._id === word._id)}
                  saved={savedWordIds.includes(word._id)}
                  onSave={() => toggleSavedWord(word._id)}
                  onReviewed={() => setDismissedDueIds((current) => [...current, word._id])}
                />
              ))}

              {feedMode === "for-you" && snapshot.readings[0] ? (
                <ReadingPost key={snapshot.readings[0]._id} course={snapshot.course} reading={snapshot.readings[0]} />
              ) : null}
              {feedMode === "for-you" && snapshot.missedExercise ? (
                <ExerciseReviewPost course={snapshot.course} lesson={snapshot.lesson} exercise={snapshot.missedExercise} />
              ) : null}
              {feedMode === "for-you" && snapshot.supplementalCourse && snapshot.supplementalLesson && snapshot.supplementalVocabulary ? (
                <VocabularyPost
                  cardKey={`stretch-${snapshot.supplementalVocabulary._id}`}
                  course={snapshot.supplementalCourse}
                  lesson={snapshot.supplementalLesson}
                  word={snapshot.supplementalVocabulary}
                  isDue={false}
                  saved={savedWordIds.includes(snapshot.supplementalVocabulary._id)}
                  onSave={() => toggleSavedWord(snapshot.supplementalVocabulary!._id)}
                  onReviewed={() => undefined}
                  category="A quick level mix"
                  promptTitle={`Warm up with HSK ${snapshot.supplementalCourse.level}`}
                />
              ) : null}
              {feedMode === "for-you" && (shouldRecommendTest || snapshot.suggestedExercise) ? (
                <PracticeSuggestionPost
                  course={snapshot.course}
                  lesson={snapshot.lesson}
                  testPaper={shouldRecommendTest ? snapshot.suggestedTestPaper : null}
                  exercise={snapshot.suggestedExercise}
                />
              ) : null}
              {focusedWords.length === 0 && !snapshot.readings.length && !snapshot.missedExercise ? (
                <section className="grid justify-items-center gap-3 rounded-3xl border border-border bg-card px-6 py-10 text-center">
                  <BookOpenText size={26} className="text-emerald-700" aria-hidden />
                  <h2 className="text-xl font-bold text-foreground">Your next lesson is ready</h2>
                  <p className="max-w-md text-sm text-muted-foreground">We’ll add bite-sized practice here as you explore lessons and build your review history.</p>
                  <Link to={currentLessonUrl} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Open lesson <ArrowRight size={15} aria-hidden /></Link>
                </section>
              ) : null}
              <Link to={currentLessonUrl} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-border bg-card text-sm font-semibold text-foreground transition hover:bg-muted">
                Open {snapshot.lesson.titleEn} <ArrowRight size={15} aria-hidden />
              </Link>
            </>
          ) : null}
        </main>

        {snapshot ? (
          <StudyQueuePanel
            course={snapshot.course}
            lesson={snapshot.lesson}
            dueCount={dueWords.length}
            missedCount={snapshot.missedExercise ? 1 : 0}
            completedLessons={snapshot.completedLessons}
            totalLessons={snapshot.totalLessons}
            incompleteSections={snapshot.incompleteSections}
            savedCount={savedWordIds.length}
          />
        ) : null}
      </div>

      <section className="grid gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Explore</p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-foreground">Course library</h2>
          </div>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">HSK 1–9</span>
        </div>
        {isPending ? <PageSkeleton compact variant="courses" /> : <CourseGrid courses={courses} />}
      </section>
    </div>
  );
}
