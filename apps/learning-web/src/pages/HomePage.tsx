import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpenText, Sparkles } from "lucide-react";
import { Link } from "react-router";
import type { IVocabulary } from "@repo/types";
import { PageSkeleton } from "@/components/loading/PageSkeleton";
import { usePublishedCoursesQuery } from "@/features/course/queries/firestore-course.queries";
import { useLearningFeed } from "@/features/learning-feed/hooks/useLearningFeed";
import { DailyFocusPanel } from "@/features/learning-feed/components/DailyFocusPanel";
import { StudyQueuePanel } from "@/features/learning-feed/components/StudyQueuePanel";
import { VocabularyPost } from "@/features/learning-feed/components/VocabularyPost";
import { ReadingPost } from "@/features/learning-feed/components/ReadingPost";
import { GrammarPost } from "@/features/learning-feed/components/GrammarPost";
import { ExerciseReviewPost } from "@/features/learning-feed/components/ExerciseReviewPost";
import { PracticeSuggestionPost } from "@/features/learning-feed/components/PracticeSuggestionPost";
import { useActivityTracking } from "@/features/activity/ActivityTrackingProvider";
import { isAccessTokenActive, useLearnerAuthStore } from "@/stores/learnerAuth.store";
import { CATALOG_QUERY_STALE_TIME_MS } from "@/lib/queryStaleTimes";
import { countFlashcardsReviewedToday } from "@/features/learning-feed/utils/daily-focus";

const EMPTY_COURSES: never[] = [];
const SAVED_WORDS_KEY = "hsk.learning-feed.saved-words.v1";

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
  const [reviewedToday, setReviewedToday] = useState(countFlashcardsReviewedToday);
  const { updateContext } = useActivityTracking();
  const savedWordIdSet = useMemo(() => new Set(savedWordIds), [savedWordIds]);

  useEffect(() => {
    if (!snapshot) return;
    updateContext({
      routePath: "/",
      courseId: snapshot.course._id,
      courseSlug: snapshot.course.slug,
      lessonId: snapshot.lesson._id,
      lessonOrder: snapshot.lesson.order,
      lessonTitle: snapshot.lesson.titleEn,
      section: "flashcards",
      sectionLabel: "Personalized learning feed",
    });
  }, [snapshot, updateContext]);

  useEffect(() => {
    const syncReviewedCount = () => setReviewedToday(countFlashcardsReviewedToday());
    const intervalId = window.setInterval(syncReviewedCount, 30_000);
    window.addEventListener("storage", syncReviewedCount);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("storage", syncReviewedCount);
    };
  }, []);

  const handleSaveWord = useCallback((word: IVocabulary) => {
    toggleSavedWord(word._id);
  }, [toggleSavedWord]);

  const handleReview = useCallback(() => {
    setReviewedToday(countFlashcardsReviewedToday());
  }, []);

  const focusNow = () => {
    document.getElementById("daily-vocabulary-review")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const shouldRecommendTest = Boolean(
    snapshot?.suggestedTestPaper &&
      (snapshot.recentCourseAttempts >= 5 || snapshot.recentCompletedLessons > 0),
  );
  const currentLessonUrl = snapshot
    ? `/course/${snapshot.course.slug}/lesson/${snapshot.lesson.order}`
    : "/courses";

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm sm:px-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Personalized for your learning</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-foreground sm:text-3xl">Your Chinese feed</h1>
          <p className="mt-1 text-sm text-muted-foreground">Practice, review mistakes, and check your HSK progress.</p>
        </div>
        <Link to="/courses" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground transition hover:bg-muted">
          All HSK tracks <ArrowRight size={15} aria-hidden />
        </Link>
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <main className="grid w-full min-w-0 content-start gap-2.5">
          <nav aria-label="Learning feed filters" className="flex gap-1 rounded-lg border border-border bg-card p-1 shadow-sm">
            <button type="button" onClick={() => setFeedMode("for-you")} aria-pressed={feedMode === "for-you"} className="min-h-9 flex-1 rounded-md px-3 text-sm font-bold text-muted-foreground transition hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground">For you</button>
            <button type="button" onClick={() => setFeedMode("quick")} aria-pressed={feedMode === "quick"} className="inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold text-muted-foreground transition hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground"><Sparkles size={15} aria-hidden /> Quick practice</button>
          </nav>

          <DailyFocusPanel reviewedCount={reviewedToday} onStart={focusNow} />
          {isPending || (courses.length > 0 && isLoading && !snapshot) ? <PageSkeleton compact variant="courses" /> : null}
          {isError && courses.length === 0 ? <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">Could not load learning content. Please refresh the page.</p> : null}
          {error && !snapshot ? <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">We couldn’t prepare your feed. Open the course library to keep learning.</p> : null}

          {snapshot ? (
            <>
              <p className="px-1 text-xs text-muted-foreground" aria-live="polite">{feedMode === "quick" ? "A focused session based on your due words and recent answers." : `Fresh for HSK ${snapshot.course.level} · based on your recent lessons and practice.`}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Your active track</p>
                  <p className="mt-0.5 text-sm text-foreground"><strong>{snapshot.course.titleEn}</strong> <span className="text-muted-foreground">· Lesson {snapshot.lesson.order}: {snapshot.lesson.titleEn}</span></p>
                </div>
                <Link to={currentLessonUrl} className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline">
                  Continue <ArrowRight size={14} aria-hidden />
                </Link>
              </div>

              {feedMode === "quick" ? <>
                {snapshot.mistakes.map(({ exercise, lesson }) => (
                  <ExerciseReviewPost key={exercise._id} course={snapshot.course} lesson={lesson} exercise={exercise} />
                ))}
                {snapshot.suggestedExercise || shouldRecommendTest ? (
                  <PracticeSuggestionPost course={snapshot.course} lesson={snapshot.lesson} testPaper={shouldRecommendTest ? snapshot.suggestedTestPaper : null} exercise={snapshot.suggestedExercise} />
                ) : null}
              </> : null}

              {snapshot.vocabulary.length ? (
                <VocabularyPost
                  id="daily-vocabulary-review"
                  course={snapshot.course}
                  lesson={snapshot.lesson}
                  vocabulary={snapshot.vocabulary}
                  dueCount={snapshot.dueVocabularyIds.length}
                  savedWordIds={savedWordIdSet}
                  onSave={handleSaveWord}
                  onReview={handleReview}
                  category={snapshot.dueVocabularyIds.length ? `${snapshot.dueVocabularyIds.length} due or new cards` : "Daily vocabulary"}
                  promptTitle="Review vocabulary from your active lesson"
                />
              ) : null}

              {feedMode === "for-you" ? snapshot.readings.length ? Array.from({ length: Math.min(2, snapshot.readings.length) }, (_, index) => {
                const readingIndex = (snapshot.courseAttempts + index) % snapshot.readings.length;
                const reading = snapshot.readings[readingIndex]!;
                return <ReadingPost key={reading._id} course={snapshot.course} lesson={snapshot.lesson} reading={reading} />;
              }) : null : null}
              {feedMode === "for-you" && snapshot.grammar.length ? (
                <GrammarPost course={snapshot.course} lesson={snapshot.lesson} grammar={snapshot.grammar[snapshot.courseAttempts % snapshot.grammar.length]!} />
              ) : null}
              {feedMode === "for-you" ? snapshot.mistakes.map(({ exercise, lesson }) => (
                <ExerciseReviewPost key={exercise._id} course={snapshot.course} lesson={lesson} exercise={exercise} />
              )) : null}
              {feedMode === "for-you" && snapshot.supplementalCourse && snapshot.supplementalLesson && snapshot.supplementalVocabulary ? (
                <VocabularyPost
                  course={snapshot.supplementalCourse}
                  lesson={snapshot.supplementalLesson}
                  vocabulary={[snapshot.supplementalVocabulary]}
                  dueCount={0}
                  savedWordIds={savedWordIdSet}
                  onSave={handleSaveWord}
                  onReview={handleReview}
                  category="Level mix · light review"
                  promptTitle={`Try one word from HSK ${snapshot.supplementalCourse.level}`}
                  defaultDueOnly={false}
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
              {!snapshot.vocabulary.length && !snapshot.readings.length && !snapshot.grammar.length && !snapshot.mistakes.length ? (
                <section className="grid justify-items-center gap-2 rounded-2xl border border-border bg-card px-5 py-7 text-center">
                  <BookOpenText size={24} className="text-emerald-700" aria-hidden />
                  <h2 className="font-bold text-foreground">Your next lesson is ready</h2>
                  <p className="max-w-md text-sm text-muted-foreground">Open the lesson to start building a personalized practice feed.</p>
                  <Link to={currentLessonUrl} className="mt-1 inline-flex min-h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Open lesson <ArrowRight size={14} aria-hidden /></Link>
                </section>
              ) : null}
            </>
          ) : null}
        </main>

        {snapshot ? (
          <StudyQueuePanel
            course={snapshot.course}
            lesson={snapshot.lesson}
            dueCount={snapshot.dueVocabularyIds.length}
            missedCount={snapshot.mistakes.length}
            completedLessons={snapshot.completedLessons}
            totalLessons={snapshot.totalLessons}
            incompleteSections={snapshot.incompleteSections}
            savedCount={savedWordIds.length}
            attempts={snapshot.courseAttempts}
            accuracy={snapshot.courseAccuracy}
          />
        ) : null}
      </div>
    </div>
  );
}
