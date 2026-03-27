import { EXERCISE_TYPES } from "@repo/types";

// ─── HSK Levels ───────────────────────────────────────────────
export const HSK_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type HskLevel = (typeof HSK_LEVELS)[number];

// ─── Exercise types (re-exported from types) ──────────────────
export { EXERCISE_TYPES };

// ─── Lesson Types ─────────────────────────────────────────────
export const LESSON_TYPES = ["standard", "workbook"] as const;
export type LessonType = (typeof LESSON_TYPES)[number];

// ─── Parts of Speech ─────────────────────────────────────────
export const PARTS_OF_SPEECH = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "preposition",
  "conjunction",
  "interjection",
  "measure word",
  "particle",
  "numeral",
  "proper noun",
  "other",
] as const;

// ─── Standard Lesson Tabs ─────────────────────────────────────
export const STANDARD_TABS = [
  "vocabulary",
  "reading",
  "grammar",
  "characters",
  "culture",
  "flashcards",
  "exercises",
] as const;

// ─── Workbook Lesson Tabs ────────────────────────────────────
export const WORKBOOK_TABS = ["listening", "reading", "writing"] as const;

// ─── API Base Path ────────────────────────────────────────────
export const API_VERSION = "/api/v1";
