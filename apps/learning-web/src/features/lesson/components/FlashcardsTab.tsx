import { useEffect, useMemo, useState } from "react";
import type { IVocabulary } from "@repo/types";
import { AudioButton } from "./AudioButton";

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
    return <div className="card">No vocabulary in this lesson yet.</div>;
  }

  return (
    <div className="card list">
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <span className="badge">
          Card {index + 1} of {deck.length}
        </span>
        <div className="toolbar">
          <label className="toolbar" style={{ fontSize: "0.85rem" }}>
            <input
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
            className="button ghost"
            onClick={() => {
              setDeckSeed((s) => s + 1);
              setIndex(0);
            }}
          >
            Shuffle
          </button>
          <AudioButton
            audioUrl={current.audioUrl}
            fallbackText={current.titleZh}
          />
        </div>
      </div>

      <button
        type="button"
        className="row"
        style={{
          minHeight: "220px",
          justifyContent: "center",
          textAlign: "center",
          background: "#fff",
        }}
        onClick={() => setFlipped((value) => !value)}
      >
        {!flipped ? (
          <div style={{ fontSize: "3rem", fontWeight: 600 }}>
            {current.titleZh}
          </div>
        ) : (
          <div className="list">
            <div style={{ fontSize: "1.35rem" }}>{current.pinyin}</div>
            <div style={{ fontSize: "1.2rem" }}>{current.titleEn}</div>
            <span className="badge" style={{ justifySelf: "center" }}>
              {current.partsOfSpeech}
            </span>
          </div>
        )}
      </button>

      {flipped ? (
        <div className="toolbar" style={{ justifyContent: "center" }}>
          <button
            type="button"
            className="button ghost"
            onClick={() => applyReview("again")}
          >
            Again
          </button>
          <button
            type="button"
            className="button ghost"
            onClick={() => applyReview("hard")}
          >
            Hard
          </button>
          <button
            type="button"
            className="button"
            onClick={() => applyReview("good")}
          >
            Good
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => applyReview("easy")}
          >
            Easy
          </button>
        </div>
      ) : null}

      <div className="toolbar" style={{ justifyContent: "center" }}>
        <button
          type="button"
          className="button ghost"
          onClick={() => {
            setFlipped(false);
            setIndex((value) => (value - 1 + deck.length) % deck.length);
          }}
        >
          Previous
        </button>
        <button
          type="button"
          className="button"
          onClick={() => setFlipped((value) => !value)}
        >
          Flip
        </button>
        <button
          type="button"
          className="button ghost"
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
