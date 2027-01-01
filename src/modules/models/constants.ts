// Models module constants — model picker timing, cloud-models cache lifetime, and capability detection.

import { BYTES_PER_GB, BYTES_PER_MB } from "@/lib/constants/magic-numbers";

// How long a picked local row shows its check before the sheet closes. Cloud rows draw none, so they close at once.
export const SHEET_CLOSE_DELAY_MS = 120;
export const CLOUD_MODELS_STALE_TIME_MS = 60 * 60 * 1000;
// Capabilities don't change once a model release is published; only the catalogue (which models EXIST) churns.
export const MODEL_CAPABILITIES_STALE_TIME_MS = 24 * 60 * 60 * 1000;
// One retry tolerates a momentary 5xx but doesn't burn 6 attempts on a 404 (= endpoint not exposed by this cloud build).
export const MODEL_CAPABILITIES_RETRY = 1;
// The gap between two `/api/show` requests, a frame long: a tap or a render fits between two signatures.
export const REQUEST_TURN_MS = 16;
// The cloud list opens on one screenful of rows and draws the rest once the sheet has come to rest.
export const FIRST_SCREEN_ROWS = 10;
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
// The Mac's Ollama is a request away on the same machine, so its lists are asked for again rather than trusted.
export const OLLAMA_MODELS_STALE_TIME_MS = 5000;
export const OLLAMA_DETAILS_STALE_TIME_MS = 60_000;
export const LOADED_MODELS_POLL_MS = 5000;
// Ollama writes "kept loaded" as an unload centuries away; nobody sets a real one a year ahead.
export const KEPT_LOADED_MIN_MS = 365 * 24 * 60 * 60 * 1000;
// Until this much of a download is known its bar would jump: the small files of a model can be announced first.
export const PULL_MIN_KNOWN_BYTES = 10_000_000;
// A time is shown once two layers are known or this long has passed, since the total grows as layers are found.
export const PULL_ESTIMATE_DELAY_MS = 15_000;
// Ollama announces a layer only when its turn comes, so the bar keeps this much back until all are in.
export const PULL_MAX_UNFINISHED_FRACTION = 0.99;
// Ollama reports about fifteen times a second.
export const PULL_UPDATE_INTERVAL_MS = 250;
export const PULL_SAVE_INTERVAL_MS = 5000;
// Android's curated builds change with new releases, not within a session.
export const ON_DEVICE_CATALOG_STALE_TIME_MS = 60 * 60 * 1000;
// A download stopped for want of storage is tried again once the free space grows by this much (less is the system's
// own churn), checked this often while the picker is open.
export const STORAGE_RETRY_MIN_GROWTH_BYTES = 100 * BYTES_PER_MB;
export const STORAGE_RETRY_POLL_MS = 5000;
// A download is moving while this much of it arrives within this long, 50 KB/s: one queued behind another gets less.
export const PACE_STEP_BYTES = 1_000_000;
export const PACE_WINDOW_MS = 20_000;
// One that stalled counts as moving again only at twice that pace.
export const PACE_RESTART_WINDOW_MS = PACE_WINDOW_MS / 2;
// The time left is worked out from at least this much of the run: a connection takes seconds to reach its speed.
export const ESTIMATE_MIN_SECONDS = 10;
export const ESTIMATE_MIN_BYTES = 10_000_000;
// What InstallOptimizer.swift leaves of a 16-bit tensor: an 8-bit head in groups of 128 and a 6-bit body in groups of
// 64, each group with 32 bits of scale and bias.
export const INSTALL_HEAD_RATIO = (8 + 32 / 128) / 16;
export const INSTALL_BODY_RATIO = (6 + 32 / 64) / 16;
// The architectures the engine agrees to build (ModelFamily.swift). Any other reads "not supported", never "too big".
export const ENGINE_ARCHITECTURES: ReadonlySet<string> = new Set([
  "gemma4",
  "gemma4_unified",
  "lfm3",
  "prism_hadamard_qwen35",
  "qwen3_5",
  "qwen3_5_text",
]);
// The ones Quock brings a chat template for when the build has none (ChatTemplates.swift).
export const ENGINE_TEMPLATES: ReadonlySet<string> = new Set([
  "gemma4",
  "gemma4_text",
  "gemma4_unified",
  "lfm3",
]);
// The one group size MLX gives each of its float formats; a build need not repeat it.
export const FLOAT_FORMAT_GROUPS: Readonly<Record<string, number>> = {
  mxfp8: 32,
  mxfp4: 32,
  nvfp4: 16,
};
// The smallest model size `formatModelBytes` still writes in GB.
export const GB_DISPLAY_MIN_BYTES = BYTES_PER_GB / 10;
// How long a model that just arrived stays selected in the table.
export const ARRIVED_MODEL_MS = 2000;
// Stopping a download asks first once this much of it is in.
export const PULL_STOP_ASK_BYTES = 100 * BYTES_PER_MB;
// As `ollama list` shortens a digest.
export const DIGEST_SHOWN_CHARS = 12;
// Opened in the browser, never read by Quock.
export const OLLAMA_LIBRARY_URL = "https://ollama.com/library";
