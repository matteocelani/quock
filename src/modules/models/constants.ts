// Models module constants — model picker layout, cloud-models cache lifetime, and capability detection.

// Top edge 112pt below the top of the 874pt frame in the design, the 6pt inset included.
export const MODEL_PICKER_SHEET_SNAP = "86.5%" as const;
// Delay before closing the picker after a selection so the radio animation is visible.
export const SHEET_CLOSE_DELAY_MS = 220;
export const CLOUD_MODELS_STALE_TIME_MS = 60 * 60 * 1000;
// Capabilities don't change once a model release is published; only the catalogue (which models EXIST) churns.
export const MODEL_CAPABILITIES_STALE_TIME_MS = 24 * 60 * 60 * 1000;
// One retry tolerates a momentary 5xx but doesn't burn 6 attempts on a 404 (= endpoint not exposed by this cloud build).
export const MODEL_CAPABILITIES_RETRY = 1;
// Wire values returned by /api/show inside the `capabilities[]` array.
export const VISION_CAPABILITY = "vision";
export const THINKING_CAPABILITY = "thinking";
export const TOOLS_CAPABILITY = "tools";
export const COMPLETION_CAPABILITY = "completion";
// Default-model fallback priority — lower-case substring match, first hit wins. Absent keys are skipped and
// pickDefault falls back to the first available model, so a churned catalogue still resolves to something usable.
export const DEFAULT_MODEL_PRIORITY: readonly string[] = [
  "kimi",
  "gemma",
  "gpt-oss",
  "qwen",
  "llama",
];
// Ollama's MLX catalogue changes with new releases, not within a session.
export const ON_DEVICE_CATALOG_STALE_TIME_MS = 60 * 60 * 1000;
// A download stopped for want of storage is tried again once the free space grows by this much (less is the system's
// own churn), checked this often while the picker is open.
export const STORAGE_RETRY_MIN_GROWTH_BYTES = 100 * 1024 * 1024;
export const STORAGE_RETRY_POLL_MS = 5000;
