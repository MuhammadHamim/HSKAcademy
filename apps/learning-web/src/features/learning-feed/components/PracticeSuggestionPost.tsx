import { ArrowRight, ClipboardCheck, Dumbbell } from "lucide-react";
import { Link } from "react-router";
import type { ICourse, IExercise, ILesson } from "@repo/types";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";
import { FeedPost } from "./FeedPost";

export function PracticeSuggestionPost({
  course,
  lesson,
  testPaper,
  exercise,
}: {
  course: ICourse;
  lesson: ILesson;
  testPaper: LearnerTestPaper | null;
  exercise: IExercise | null;
}) {
  if (testPaper) {
    return (
      <FeedPost category="Your next checkpoint" level={course.level} title="Ready to see what you remember?">
        <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4 dark:border-violet-900/60 dark:bg-violet-950/20">
          <p className="font-bold text-foreground">{testPaper.titleEn}</p>
          {testPaper.titleZh ? <p className="hanzi-text mt-1 text-lg text-muted-foreground">{testPaper.titleZh}</p> : null}
          <p className="mt-2 text-sm text-muted-foreground">{testPaper.items.length} questions · Use it to check how well your recent study is sticking.</p>
        </div>
        <Link to={`/course/${course.slug}/test-paper/${testPaper.slug}`} className="inline-flex min-h-10 w-fit items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
          <ClipboardCheck size={16} aria-hidden /> Take this test <ArrowRight size={15} aria-hidden />
        </Link>
      </FeedPost>
    );
  }

  if (!exercise) return null;
  return (
    <FeedPost category="Suggested practice" level={course.level} title="Try one more exercise">
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900/60 dark:bg-sky-950/20">
        <p className="text-xs font-bold uppercase tracking-wide text-sky-800 dark:text-sky-200">{exercise.section} · {lesson.titleEn}</p>
        <p className="mt-2 font-semibold text-foreground">{exercise.title.en || "Practice question"}</p>
        {exercise.title.zh ? <p className="hanzi-text mt-1 text-lg text-muted-foreground">{exercise.title.zh}</p> : null}
      </div>
      <Link to={`/course/${course.slug}/lesson/${lesson.order}/exercises`} className="inline-flex min-h-10 w-fit items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
        <Dumbbell size={15} aria-hidden /> Practice this skill <ArrowRight size={15} aria-hidden />
      </Link>
    </FeedPost>
  );
}
