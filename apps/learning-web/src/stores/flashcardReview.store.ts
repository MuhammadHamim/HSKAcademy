import { create } from "zustand";

export type FlashcardReview = {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: string;
  lastReviewedAt: string;
  lastRating?: FlashcardRating;
};

export type FlashcardRating = "again" | "hard" | "good" | "easy";

type FlashcardReviewMap = Record<string, FlashcardReview>;

type FlashcardReviewStore = {
  reviewsByScope: Record<string, FlashcardReviewMap>;
  hydratedScopes: Record<string, boolean>;
  hydrateScope: (courseId: string, lessonId: string) => void;
  setReview: (
    courseId: string,
    lessonId: string,
    vocabularyId: string,
    review: FlashcardReview,
  ) => void;
  mergeReviews: (
    courseId: string,
    lessonId: string,
    reviews: FlashcardReviewMap,
  ) => void;
};

function getScopeKey(courseId: string, lessonId: string): string {
  return `${courseId}:${lessonId}`;
}

function getStorageKey(courseId: string, lessonId: string): string {
  return `hsk.lesson.flashcards.sr.${courseId}.${lessonId}`;
}

function isValidReview(value: unknown): value is FlashcardReview {
  if (!value || typeof value !== "object") return false;

  const review = value as Partial<FlashcardReview>;
  return (
    typeof review.repetitions === "number" &&
    typeof review.intervalDays === "number" &&
    typeof review.easeFactor === "number" &&
    typeof review.dueAt === "string" &&
    typeof review.lastReviewedAt === "string" &&
    (review.lastRating === undefined ||
      review.lastRating === "again" ||
      review.lastRating === "hard" ||
      review.lastRating === "good" ||
      review.lastRating === "easy")
  );
}

function readLocalReviews(
  courseId: string,
  lessonId: string,
): FlashcardReviewMap {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(getStorageKey(courseId, lessonId));
    if (!raw) return {};

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};

    const mapped: FlashcardReviewMap = {};
    for (const [vocabularyId, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (!isValidReview(value)) {
        continue;
      }

      mapped[vocabularyId] = value;
    }

    return mapped;
  } catch {
    return {};
  }
}

function writeLocalReviews(
  courseId: string,
  lessonId: string,
  reviews: FlashcardReviewMap,
): void {
  if (typeof window === "undefined") return;

  const storageKey = getStorageKey(courseId, lessonId);
  if (Object.keys(reviews).length === 0) {
    window.localStorage.removeItem(storageKey);
    return;
  }

  window.localStorage.setItem(storageKey, JSON.stringify(reviews));
}

export const useFlashcardReviewStore = create<FlashcardReviewStore>(
  (set, get) => ({
    reviewsByScope: {},
    hydratedScopes: {},
    hydrateScope: (courseId, lessonId) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      if (get().hydratedScopes[scopeKey]) {
        return;
      }

      const reviews = readLocalReviews(courseId, lessonId);

      set((state) => ({
        reviewsByScope: {
          ...state.reviewsByScope,
          [scopeKey]: reviews,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    setReview: (courseId, lessonId, vocabularyId, review) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const currentReviews = get().reviewsByScope[scopeKey] ?? {};
      const nextReviews = {
        ...currentReviews,
        [vocabularyId]: review,
      };

      writeLocalReviews(courseId, lessonId, nextReviews);

      set((state) => ({
        reviewsByScope: {
          ...state.reviewsByScope,
          [scopeKey]: nextReviews,
        },
        hydratedScopes: {
          ...state.hydratedScopes,
          [scopeKey]: true,
        },
      }));
    },
    mergeReviews: (courseId, lessonId, incomingReviews) => {
      const scopeKey = getScopeKey(courseId, lessonId);
      const merged = { ...(get().reviewsByScope[scopeKey] ?? {}) };
      for (const [vocabularyId, review] of Object.entries(incomingReviews)) {
        if (!isValidReview(review)) continue;
        const existing = merged[vocabularyId];
        if (!existing || review.lastReviewedAt > existing.lastReviewedAt) {
          merged[vocabularyId] = review;
        }
      }
      writeLocalReviews(courseId, lessonId, merged);
      set((state) => ({
        reviewsByScope: { ...state.reviewsByScope, [scopeKey]: merged },
        hydratedScopes: { ...state.hydratedScopes, [scopeKey]: true },
      }));
    },
  }),
);

export function getFlashcardReviewScopeKey(
  courseId: string,
  lessonId: string,
): string {
  return getScopeKey(courseId, lessonId);
}
