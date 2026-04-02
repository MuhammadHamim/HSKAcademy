// Keep core learner content hot in-memory for the active browser session.
export const SESSION_QUERY_STALE_TIME_MS = Number.POSITIVE_INFINITY;

// Prevent frequent garbage collection that would force re-fetches mid-session.
export const SESSION_QUERY_GC_TIME_MS = 8 * 60 * 60_000;

export const CATALOG_QUERY_STALE_TIME_MS = SESSION_QUERY_STALE_TIME_MS;
export const LESSON_CONTENT_QUERY_STALE_TIME_MS = SESSION_QUERY_STALE_TIME_MS;
