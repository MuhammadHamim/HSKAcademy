// Dynamic learner/account data: refresh periodically for consistency.
export const SESSION_QUERY_STALE_TIME_MS = 60_000;

// Retain inactive queries for back/forward navigation without overgrowing memory.
export const SESSION_QUERY_GC_TIME_MS = 30 * 60_000;

// Public catalog changes rarely; keep cache warm longer.
export const CATALOG_QUERY_STALE_TIME_MS = 10 * 60_000;

// Lesson content is mostly static post-publish.
export const LESSON_CONTENT_QUERY_STALE_TIME_MS = 15 * 60_000;
