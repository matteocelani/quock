// Constants shared across 2+ modules. Design values live in `@/lib/design/tokens`; module-local values in `modules/<feature>/constants.ts`.

// Clock units shared by lib's retry timing, the chat's durations, stamps and pacing, and the models' download estimates.
export const MS_PER_SECOND = 1000;
export const SECONDS_PER_MINUTE = 60;

// Binary byte units for on-disk sizes (SQLite blobs, model weights); attachment caps use the chat's decimal MB.
export const BYTES_PER_MB = 1024 ** 2;
export const BYTES_PER_GB = 1024 ** 3;
// What Ollama and macOS mean by the same words.
export const DECIMAL_BYTES_PER_MB = 1000 ** 2;
export const DECIMAL_BYTES_PER_GB = 1000 ** 3;

// Two presses on one row of a Mac list this close together open it, as the Finder has them.
export const DOUBLE_CLICK_MS = 500;

// A Mac window asked for and not up by now did not open; it takes well under a second.
export const MAC_WINDOW_OPEN_TIMEOUT_MS = 5000;

// Query layer — TanStack Query default stale time.
export const QUERY_STALE_TIME_MS = 30_000;

// DB layer.
export const EXCERPT_LENGTH = 80;
export const INITIAL_USER_VERSION = 0;
// SQLite cannot rebuild its file while a read is under way; a screen's reads are over well within this second.
export const DB_RECLAIM_TRIES = 20;
export const DB_RECLAIM_RETRY_MS = 50;

// Web search is on for every new chat row: the globe reads active from the first frame, and it is capability-gated
// downstream so a model without tools ignores it. Existing chats keep whatever they already had.
export const WEB_SEARCH_DEFAULT_ON = true;

// How long a toast carrying Undo stays up; a deferred delete commits on the same clock.
export const TOAST_UNDO_DURATION_MS = 6000;

// Memory: every fact rides on every message, so the cap is a prompt budget (~1.3k tokens typical, ~3.5k worst case
// when full), not a storage one; the oldest fact makes room for a new one.
export const MEMORY_MAX_FACTS = 50;
// Code points; a longer fact is rejected back to the model, never truncated. One plain sentence even in Italian or German.
export const MEMORY_FACT_MAX_CHARS = 200;

// Device keypair (Ed25519 / SSH wire format).
// SecureStore slot for the persisted Ed25519 seed (32 raw bytes, base64). The full secret is re-derived on reload.
export const KEYPAIR_SEED_STORE_KEY = "ollama_ed25519_seed";
// Ed25519 raw byte lengths defined by the curve / RFC 8032.
export const ED25519_SEED_BYTES = 32;
export const ED25519_PUBLIC_KEY_BYTES = 32;
export const ED25519_SECRET_KEY_BYTES = 64;
// SSH wire-format markers for ed25519 keys, per RFC 4253 §6.6 + draft-bjh21-ssh-ed25519.
export const SSH_ED25519_TYPE = "ssh-ed25519";
// Length-prefix bytes in the SSH wire format are 32-bit big-endian.
export const SSH_LENGTH_PREFIX_BYTES = 4;

// How long a downloaded model stays in memory once no chat on screen uses it: loading it again takes seconds.
export const ON_DEVICE_UNLOAD_DELAY_MS = 10_000;
// Token cap of a chat title on a downloaded model, thinking off: CHAT_GENERATED_TITLE_MAX_CHARS (48) at about one token
// a character, more than most scripts cost, plus the quotes, markdown or "Title:" label small models add.
export const ON_DEVICE_ASIDE_MAX_TOKENS = 64;
