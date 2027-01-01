export const OLLAMA_DEFAULT_PORT = 11434;
export const OLLAMA_DEFAULT_ADDRESS = `http://127.0.0.1:${OLLAMA_DEFAULT_PORT}`;
export const OLLAMA_MIN_VERSION = "0.34.3";

// A server on the same Mac answers these in milliseconds; a longer wait means it is not there.
export const OLLAMA_PROBE_TIMEOUT_MS = 2000;
export const OLLAMA_RETRY_INTERVAL_MS = 5000;

// How long a state lasts before the interface says something about it.
export const OLLAMA_SILENT_CHECK_MS = 600;
export const OLLAMA_SLOW_START_MS = 20_000;

// A large model read from disk sends no byte until its first token.
export const OLLAMA_IDLE_DEADLINE_MS = 600_000;
