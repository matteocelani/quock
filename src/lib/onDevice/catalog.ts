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
  // Writes better Italian than qwen3.5:2b, and faster; knows few facts. Measured on an M4 Max: 234 tok/s at 1.6 GB.
  "lfm3:1.7b-mlx-bf16",
  // Gemma 4 e2b with NVIDIA's training on top: same table on flash, same memory, a little slower.
  "nemotron-3.5-bolt:e2b-mlx-bf16",
  // A GGUF of three-valued weights, repacked for MLX at install. Better than qwen3.5:2b at sums and instructions, as poor
  // in Italian. Measured on an M4 Max: 142 tok/s at 1.4 GB.
  "bonsai-2:4b",
  // The same made from a 9b, its input table on flash: more right answers than the 4b, its Italian grammar still poor.
  // 49 tok/s at 2.7 GB on the same Mac, 8 to 9 words a second on an 8 GB iPhone.
  "bonsai-2:9b",
] as const;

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

// Models that get none of the remembered facts. On the bench, with a fact in the request, qwen3.5:0.8b got 37 plain
// questions of 140 wrong instead of 10, and lfm3:1.7b named the notes in 11 plain answers of 40.
export const WITHOUT_MEMORY_FACTS: readonly string[] = ["qwen3.5:0.8b", "lfm3:1.7b"];
