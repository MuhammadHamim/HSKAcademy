import { useState } from "react";
import { Volume2 } from "lucide-react";
import type { ICourse, ILesson, IVocabulary } from "@repo/types";
import { playAudioOrTts } from "@/lib/audio";
import { toLowercasePinyin } from "@/lib/pinyin";
import { useFlashcardReviewStore } from "@/stores/flashcardReview.store";
import { FeedPost, SaveWordButton } from "./FeedPost";

export function VocabularyPost({
  course,
  lesson,
  word,
  isDue,
  saved,
  onSave,
  onReviewed,
  cardKey,
  category,
  promptTitle,
}: {
  course: ICourse;
  lesson: ILesson;
  word: IVocabulary;
  isDue: boolean;
  saved: boolean;
  onSave: () => void;
  onReviewed: () => void;
  cardKey: string;
  category?: string;
  promptTitle?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  const [helpful, setHelpful] = useState(false);
  const setReview = useFlashcardReviewStore((state) => state.setReview);

  const rate = (rating: "again" | "good") => {
    const now = new Date();
    const dueAt = new Date(now);
    dueAt.setDate(dueAt.getDate() + (rating === "again" ? 1 : 3));
    setReview(course._id, lesson._id, word._id, {
      repetitions: rating === "again" ? 0 : 1,
      intervalDays: rating === "again" ? 1 : 3,
      easeFactor: 2.5,
      dueAt: dueAt.toISOString(),
      lastReviewedAt: now.toISOString(),
      lastRating: rating,
    });
    setRevealed(false);
    onReviewed();
  };

  return (
    <FeedPost
      category={category ?? (isDue ? "Due for review" : "Vocabulary in focus")}
      level={course.level}
      title={promptTitle ?? (isDue ? "Can you remember this word?" : "One useful word for today")}
      helpful={helpful}
      onHelpful={() => setHelpful((current) => !current)}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <SaveWordButton saved={saved} onClick={onSave} />
          {isDue ? (
            <>
              <button type="button" disabled={!revealed} onClick={() => rate("again")} className="min-h-9 rounded-xl border border-border px-3 text-xs font-semibold text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40">Review tomorrow</button>
              <button type="button" disabled={!revealed} onClick={() => rate("good")} className="min-h-9 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">Got it · 3 days</button>
            </>
          ) : null}
        </div>
      }
    >
      <button
        type="button"
        onClick={() => setRevealed((current) => !current)}
        aria-expanded={revealed}
        aria-controls={`word-answer-${cardKey}`}
        className="group grid min-h-44 place-items-center rounded-2xl border border-emerald-900/10 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-5 text-center transition hover:border-emerald-700/30 dark:from-emerald-950/25 dark:via-card dark:to-teal-950/20"
      >
        <span>
          <span className="hanzi-text block text-5xl font-bold tracking-wide text-emerald-800 dark:text-emerald-200">{word.titleZh}</span>
          <span className="mt-2 block text-sm text-muted-foreground">{revealed ? "Tap to hide the meaning" : "Think of the meaning, then reveal it"}</span>
        </span>
      </button>
      {revealed ? (
        <div id={`word-answer-${cardKey}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-3">
          <div>
            <p className="font-semibold text-foreground">{word.titleEn}</p>
            <p className="text-sm lowercase text-muted-foreground">{toLowercasePinyin(word.pinyin)}</p>
          </div>
          <button type="button" onClick={() => void playAudioOrTts(word.audioUrl, word.titleZh)} aria-label={`Play ${word.titleZh}`} className="grid size-10 place-items-center rounded-full border border-border bg-card text-foreground transition hover:bg-muted">
            <Volume2 size={17} aria-hidden />
          </button>
        </div>
      ) : null}
    </FeedPost>
  );
}
