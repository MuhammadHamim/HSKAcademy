import { lazy, Suspense } from "react";
import type { ICourse, ILesson, IVocabulary } from "@repo/types";
import { FeedPost } from "./FeedPost";

const LazyFlashcardsTab = lazy(async () => {
  const module = await import("@/features/lesson/components/FlashcardsTab");
  return { default: module.FlashcardsTab };
});

export function VocabularyPost({
  id,
  course,
  lesson,
  vocabulary,
  dueCount,
  savedWordIds,
  onSave,
  onReview,
  category,
  promptTitle,
  defaultDueOnly = true,
}: {
  id?: string;
  course: ICourse;
  lesson: ILesson;
  vocabulary: IVocabulary[];
  dueCount: number;
  savedWordIds: ReadonlySet<string>;
  onSave: (word: IVocabulary) => void;
  onReview: (word: IVocabulary) => void;
  category?: string;
  promptTitle?: string;
  defaultDueOnly?: boolean;
}) {
  return (
    <FeedPost
      id={id}
      category={category ?? (dueCount > 0 ? `${dueCount} cards due` : "Vocabulary practice")}
      level={course.level}
      title={promptTitle ?? `Review words from ${lesson.titleEn}`}
    >
      <Suspense fallback={<div className="grid min-h-48 place-items-center rounded-xl border border-border bg-muted/30 text-sm text-muted-foreground">Preparing your review deck…</div>}>
        <LazyFlashcardsTab
          vocabulary={vocabulary}
          courseId={course._id}
          lessonId={lesson._id}
          direction="zh-en"
          defaultDueOnly={defaultDueOnly}
          savedWordIds={savedWordIds}
          onToggleSavedWord={onSave}
          onReview={(word) => onReview(word)}
        />
      </Suspense>
    </FeedPost>
  );
}
