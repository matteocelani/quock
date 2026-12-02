// Constants shared across 2+ modules. Design values live in `@/lib/design/tokens`; module-local values in `modules/<feature>/constants.ts`.

// Query layer — TanStack Query default stale time.
export const QUERY_STALE_TIME_MS = 30_000;

// DB layer.
export const EXCERPT_LENGTH = 80;
export const INITIAL_USER_VERSION = 0;

// Web search is on for every new chat row: the globe reads active from the first frame, and it is capability-gated
// downstream so a model without tools ignores it. Existing chats keep whatever they already had.
export const WEB_SEARCH_DEFAULT_ON = true;

// Toast auto-dismiss windows. A toast carrying Undo stays longer, and a deferred delete commits on the same clock.
export const TOAST_DEFAULT_DURATION_MS = 3000;
export const TOAST_INFO_DURATION_MS = 4000;
export const TOAST_ERROR_DURATION_MS = 6000;
export const TOAST_UNDO_DURATION_MS = 6000;
