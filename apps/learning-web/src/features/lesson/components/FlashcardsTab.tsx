import { useEffect, useMemo, useState } from "react";
import { RotateCw, Sparkles, Volume2 } from "lucide-react";
import type { IVocabulary } from "@repo/types";
import { playAudioOrTts } from "@/lib/audio";

type FlashcardsTabProps = {
  vocabulary: IVocabulary[];
  courseId: string;
  lessonId: string;
};

type Difficulty = "again" | "hard" | "good" | "easy";

type FlashcardReview = {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: string;
  lastReviewedAt: string;
};

function shuffle<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

function getStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.flashcards.sr.${courseId}.${lessonId}`;
}

function readStoredReviews(
  courseId: string,
  lessonId: string,
): Record<string, FlashcardReview> {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(getStorageKey(courseId, lessonId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, FlashcardReview>;
  } catch {
    return {};
  }
}

function writeStoredReviews(
  courseId: string,
  lessonId: string,
  reviews: Record<string, FlashcardReview>,
) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    getStorageKey(courseId, lessonId),
    JSON.stringify(reviews),
  );
}

function computeNextReview(
  previous: FlashcardReview | undefined,
  difficulty: Difficulty,
): FlashcardReview {
  const now = new Date();
  const previousEase = previous?.easeFactor ?? 2.5;
  const previousInterval = previous?.intervalDays ?? 0;
  const previousReps = previous?.repetitions ?? 0;

  let repetitions = previousReps;
  let intervalDays = previousInterval;
  let easeFactor = previousEase;

  if (difficulty === "again") {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, previousEase - 0.2);
  }

  if (difficulty === "hard") {
    repetitions = previousReps + 1;
    intervalDays = Math.max(1, Math.round((previousInterval || 1) * 1.2));
    easeFactor = Math.max(1.3, previousEase - 0.12);
  }

  if (difficulty === "good") {
    repetitions = previousReps + 1;
    if (repetitions <= 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 3;
    else
      intervalDays = Math.max(
        4,
        Math.round((previousInterval || 3) * previousEase),
      );
  }

  if (difficulty === "easy") {
    repetitions = previousReps + 1;
    easeFactor = previousEase + 0.15;
    if (repetitions <= 1) intervalDays = 4;
    else
      intervalDays = Math.max(
        6,
        Math.round((previousInterval || 4) * easeFactor * 1.1),
      );
  }

  const dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + intervalDays);

  return {
    repetitions,
    intervalDays,
    easeFactor,
    dueAt: dueDate.toISOString(),
    lastReviewedAt: now.toISOString(),
  };
}

export function FlashcardsTab({
  vocabulary,
  courseId,
  lessonId,
}: FlashcardsTabProps) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [deckSeed, setDeckSeed] = useState(0);
  const [dueOnly, setDueOnly] = useState(true);
  const [reviews, setReviews] = useState<Record<string, FlashcardReview>>(() =>
    readStoredReviews(courseId, lessonId),
  );

  useEffect(() => {
    setReviews(readStoredReviews(courseId, lessonId));
    setIndex(0);
    setFlipped(false);
  }, [courseId, lessonId]);

  const dueCardIds = useMemo(() => {
    const now = Date.now();
    const due = new Set<string>();

    for (const item of vocabulary) {
      const review = reviews[item._id];
      if (!review) {
        due.add(item._id);
        continue;
      }

      const dueAt = new Date(review.dueAt).getTime();
      if (!dueAt || dueAt <= now) {
        due.add(item._id);
      }
    }

    return due;
  }, [reviews, vocabulary]);

  const deck = useMemo(() => {
    if (!vocabulary.length) return [];
    const source = deckSeed === 0 ? vocabulary : shuffle(vocabulary);
    if (!dueOnly) return source;

    const filtered = source.filter((item) => dueCardIds.has(item._id));
    return filtered.length ? filtered : source;
  }, [deckSeed, dueCardIds, dueOnly, vocabulary]);

  useEffect(() => {
    if (index < deck.length) return;
    setIndex(0);
  }, [deck.length, index]);

  const current = deck[index];
  const dueCount = dueCardIds.size;

  const applyReview = (difficulty: Difficulty) => {
    if (!current) return;

    setReviews((prev) => {
      const next = {
        ...prev,
        [current._id]: computeNextReview(prev[current._id], difficulty),
      };
      writeStoredReviews(courseId, lessonId, next);
      return next;
    });

    setFlipped(false);
    setIndex((value) => (value + 1) % Math.max(deck.length, 1));
  };

  if (!current) {
    return (
      <div className="rounded-md border border-stone-200 bg-white/90 p-4 text-sm text-stone-600 shadow-sm">
        No vocabulary in this lesson yet.
      </div>
    );
  }

  return (
    <div className="grid gap-3 rounded-md border border-stone-200 bg-gradient-to-br from-white via-amber-50/60 to-rose-50/50 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
          <Sparkles size={13} aria-hidden />
          Card {index + 1} of {deck.length}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:border-amber-300 hover:bg-amber-50">
            <input
              className="accent-red-600"
              type="checkbox"
              checked={dueOnly}
              onChange={(event) => {
                setDueOnly(event.target.checked);
                setIndex(0);
              }}
            />
            Due only ({dueCount})
          </label>

          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 active:translate-y-0.5"
            onClick={() => {
              setDeckSeed((seed) => seed + 1);
              setIndex(0);
            }}
          >
            <RotateCw size={13} aria-hidden />
            Shuffle
          </button>
        </div>
      </div>

      <div className="grid gap-3 rounded-md border border-orange-200/70 bg-white/60 p-3">
        <div className="text-center text-xs font-semibold uppercase tracking-[0.14em] text-stone-500">
          Vocabulary card
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            className="group relative grid min-h-[250px] w-full max-w-3xl cursor-pointer place-items-center rounded-md border border-orange-200 bg-gradient-to-br from-orange-100 via-amber-100 to-rose-100 p-5 text-center shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-lg active:translate-y-0.5"
            onClick={() => {
              setFlipped((value) => !value);
              void playAudioOrTts(current.audioUrl, current.titleZh);
            }}
          >
            <span className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-md border border-orange-200 bg-white/80 text-amber-700 transition-colors group-hover:border-amber-300 group-hover:bg-amber-100">
              <Volume2 size={14} aria-hidden />
            </span>

            {!flipped ? (
              <div className="grid justify-items-center gap-2">
                <div className="text-7xl font-black leading-none tracking-tight text-red-700 sm:text-8xl">
                  {current.titleZh}
                </div>
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700">
                  Tap to flip and hear pronunciation
                </div>
              </div>
            ) : (
              <div className="grid justify-items-center gap-2">
                <div className="text-2xl font-bold uppercase tracking-[0.08em] text-amber-700">
                  {current.pinyin}
                </div>
                <div className="text-xl font-bold text-stone-900">
                  {current.titleEn}
                </div>
                <span className="inline-flex rounded-md border border-stone-200 bg-white px-3 py-1 text-xs font-semibold text-stone-700">
                  {current.partsOfSpeech}
                </span>
              </div>
            )}
          </button>
        </div>
      </div>

      {flipped ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:translate-y-0.5"
            onClick={() => applyReview("again")}
          >
            Again
          </button>
          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700 active:translate-y-0.5"
            onClick={() => applyReview("hard")}
          >
            Hard
          </button>
          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-700 shadow-sm transition-all duration-200 hover:bg-amber-100 active:translate-y-0.5"
            onClick={() => applyReview("good")}
          >
            Good
          </button>
          <button
            type="button"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-red-700 bg-red-600 px-3 text-xs font-semibold text-white shadow-sm transition-all duration-200 hover:bg-red-700 active:translate-y-0.5"
            onClick={() => applyReview("easy")}
          >
            Easy
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 active:translate-y-0.5"
          onClick={() => {
            setFlipped(false);
            setIndex((value) => (value - 1 + deck.length) % deck.length);
          }}
        >
          Previous
        </button>
        <button
          type="button"
          className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-700 shadow-sm transition-all duration-200 hover:bg-amber-100 active:translate-y-0.5"
          onClick={() => setFlipped((value) => !value)}
        >
          Flip
        </button>
        <button
          type="button"
          className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 shadow-sm transition-all duration-200 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 active:translate-y-0.5"
          onClick={() => {
            setFlipped(false);
            setIndex((value) => (value + 1) % deck.length);
          }}
        >
          Next
        </button>
      </div>
    </div>
  );
}
