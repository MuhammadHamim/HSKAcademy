// Keep core learner content hot in-memory for the active browser session.
export const SESSION_QUERY_STALE_TIME_MS = Number.POSITIVE_INFINITY;

// Keep visited query data for the full tab session; cache resets on page reload.
export const SESSION_QUERY_GC_TIME_MS = Number.POSITIVE_INFINITY;

export const CATALOG_QUERY_STALE_TIME_MS = SESSION_QUERY_STALE_TIME_MS;
export const LESSON_CONTENT_QUERY_STALE_TIME_MS = SESSION_QUERY_STALE_TIME_MS;
