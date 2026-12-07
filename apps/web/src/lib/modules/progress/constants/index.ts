export const DB_NAME = 'rusky';
export const DB_VERSION = 1;

/** Grades are batched: a sync goes out a moment after the last one. */
export const SYNC_DEBOUNCE_MS = 2500;
