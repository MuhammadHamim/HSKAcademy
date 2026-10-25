import { Link } from "react-router";
import { ArrowRight, RotateCcw } from "lucide-react";
import type { ICourse, IExercise, ILesson } from "@repo/types";
import { FeedPost } from "./FeedPost";

export function ExerciseReviewPost({
  course,
  lesson,
  exercise,
}: {
  course: ICourse;
  lesson: ILesson;
  exercise: IExercise;
}) {
  return (
    <FeedPost category="Pick up where you left off" level={course.level} title="Give a tricky question another try">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
        <p className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">{exercise.section} · {lesson.titleEn}</p>
        <p className="mt-2 font-semibold text-foreground">{exercise.title.en || "Practice question"}</p>
        {exercise.title.zh ? <p className="hanzi-text mt-1 text-lg text-muted-foreground">{exercise.title.zh}</p> : null}
      </div>
      <Link to={`/course/${course.slug}/lesson/${lesson.order}/exercises`} className="inline-flex min-h-10 w-fit items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
        <RotateCcw size={15} aria-hidden /> Retry in lesson <ArrowRight size={15} aria-hidden />
      </Link>
    </FeedPost>
  );
}
