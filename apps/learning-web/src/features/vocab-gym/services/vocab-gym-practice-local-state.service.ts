import type {
  ID,
  IVocabGymPracticeConfig,
  VocabGymWordRating,
} from "@repo/types";

export type LocalPracticeState = Pick<
  IVocabGymPracticeConfig,
  "vocabularyOrder" | "currentVocabularyId" | "wordRatings" | "updatedAt"
>;

function getStorageKey(userId: ID, practiceId: ID): string {
  return `hsk.vocabGym.practiceState.${encodeURIComponent(userId)}.${encodeURIComponent(practiceId)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isWordRating(value: unknown): value is VocabGymWordRating {
  return (
    value === "again" ||
    value === "hard" ||
    value === "good" ||
    value === "easy"
  );
}

export function readLocalPracticeState(
  userId: ID,
  practiceId: ID,
): LocalPracticeState | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(getStorageKey(userId, practiceId));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) return null;

    const vocabularyOrder = Array.isArray(value.vocabularyOrder)
      ? Array.from(
          new Set(
            value.vocabularyOrder.filter(
              (entry): entry is string =>
                typeof entry === "string" && Boolean(entry.trim()),
            ),
          ),
        )
      : undefined;
    const wordRatings: Record<string, VocabGymWordRating> = {};
    if (isRecord(value.wordRatings)) {
      for (const [wordId, rating] of Object.entries(value.wordRatings)) {
        if (isWordRating(rating)) wordRatings[wordId] = rating;
      }
    }

    return {
      ...(vocabularyOrder ? { vocabularyOrder } : {}),
      ...(typeof value.currentVocabularyId === "string" ||
      value.currentVocabularyId === null
        ? { currentVocabularyId: value.currentVocabularyId }
        : {}),
      ...(isRecord(value.wordRatings) ? { wordRatings } : {}),
      updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export function writeLocalPracticeState(
  userId: ID,
  practiceId: ID,
  state: LocalPracticeState,
): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      getStorageKey(userId, practiceId),
      JSON.stringify(state),
    );
  } catch {
    // Local persistence is best effort; the account copy remains authoritative.
  }
}
