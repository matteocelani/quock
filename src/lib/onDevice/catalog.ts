// Curated Ollama builds per platform engine, one per family and size, each measured first.
// These lists alone decide what can be downloaded: a build joins once it has been run on a device.

import { isAndroid } from "@/lib/device/platform";

// MLX builds for Apple devices. Full-precision on purpose: the app quantizes them at install to 6-bit with an 8-bit
// head, which beat Ollama's mxfp8 builds on speed, memory and accuracy.
export const ON_DEVICE_CATALOG_APPLE = [
  "qwen3.5:0.8b-mlx-bf16",
  "qwen3.5:2b-mlx-bf16",
  // Offered only where memory allows: more than an 8 GB iPhone has. Measured on an M4 Max: 112 tok/s at 3.6 GB.
  "qwen3.5:4b-mlx-bf16",
  // Its 4.5 GB per-layer embedding table stays on flash, so this 5B-parameter model needs about 2 GB of memory.
  "gemma4:e2b-mlx-bf16",
  // Same per-layer table on flash, twice the layers' width. Measured on an M4 Max: 76 tok/s at 3.9 GB.
  "gemma4:e4b-mlx-bf16",
] as const;

// The architectures the engine agrees to build (ModelFamily.swift). Any other reads "not supported", never "too big".
export const ENGINE_ARCHITECTURES: ReadonlySet<string> = new Set([
  "gemma4",
  "gemma4_unified",
  "qwen3_5",
  "qwen3_5_text",
]);
// The ones Quock brings a chat template for when the build has none (ChatTemplates.swift).
export const ENGINE_TEMPLATES: ReadonlySet<string> = new Set([
  "gemma4",
  "gemma4_text",
  "gemma4_unified",
]);
// The one group size MLX gives each of its float formats; a build need not repeat it.
export const FLOAT_FORMAT_GROUPS: Readonly<Record<string, number>> = {
  mxfp8: 32,
  mxfp4: 32,
  nvfp4: 16,
};

// GGUF builds for llama.cpp on Android. Ollama's own quantizations, run as published: the default tag of each size.
export const ON_DEVICE_CATALOG_ANDROID = [
  "qwen3.5:0.8b",
  "qwen3.5:2b",
  "qwen3.5:4b",
  "gemma4:e2b",
] as const;

export const ON_DEVICE_CATALOG: readonly string[] =
  isAndroid()
    ? ON_DEVICE_CATALOG_ANDROID
    : ON_DEVICE_CATALOG_APPLE;

// Family and size of the models that get none of the remembered facts. On the bench, with a fact in the request, the
// smallest one answered plain questions wrongly 37 times in 140 instead of 10, and no wording of the rules cured it.
export const WITHOUT_MEMORY_FACTS: readonly string[] = ["qwen3.5:0.8b"];
