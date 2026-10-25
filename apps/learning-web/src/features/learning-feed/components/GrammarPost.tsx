import type { ICourse, IGrammar, ILesson } from "@repo/types";
import { GrammarTab } from "@/features/lesson/components/GrammarTab";
import { FeedPost } from "./FeedPost";

export function GrammarPost({
  course,
  lesson,
  grammar,
}: {
  course: ICourse;
  lesson: ILesson;
  grammar: IGrammar;
}) {
  return (
    <FeedPost category="Grammar in context" level={course.level} title={grammar.title || "A grammar point to notice"}>
      <GrammarTab grammar={[grammar]} courseId={course._id} lessonId={lesson._id} />
    </FeedPost>
  );
}
