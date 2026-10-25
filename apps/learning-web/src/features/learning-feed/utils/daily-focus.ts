const REVIEW_STORAGE_PREFIX = "hsk.lesson.flashcards.sr.";
const DAILY_GOAL_STORAGE_KEY = "hsk.learning-feed.daily-goal.v1";

function getLocalDateKey(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function countFlashcardsReviewedToday(): number {
  if (typeof window === "undefined") return 0;
  const today = getLocalDateKey(new Date());
  const reviewedIds = new Set<string>();

  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(REVIEW_STORAGE_PREFIX)) continue;

    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const reviews: unknown = JSON.parse(raw);
      if (!reviews || typeof reviews !== "object") continue;
      for (const [wordId, value] of Object.entries(reviews)) {
        if (!value || typeof value !== "object") continue;
        const lastReviewedAt = (value as { lastReviewedAt?: unknown }).lastReviewedAt;
        if (
          typeof lastReviewedAt === "string" &&
          getLocalDateKey(new Date(lastReviewedAt)) === today
        ) {
          reviewedIds.add(wordId);
        }
      }
    } catch {
      // Ignore malformed local review data and continue counting other decks.
    }
  }

  return reviewedIds.size;
}

export function readDailyReviewGoal(): number {
  if (typeof window === "undefined") return 10;
  const value = Number(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY));
  return [5, 10, 15, 20].includes(value) ? value : 10;
}

export function saveDailyReviewGoal(goal: number): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(goal));
  }
}
