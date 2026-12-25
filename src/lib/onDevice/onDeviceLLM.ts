// Runs Ollama models on the phone: MLX on iPhone, iPad and Mac, llama.cpp (GGUF) on Android.
// The native module is optional, so the simulator and Jest see `isOnDeviceSupported() === false` and calls no-op.

import { requireOptionalNativeModule } from "expo";
import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import {
  ON_DEVICE_CATALOG,
  ON_DEVICE_CATALOG_ANDROID,
} from "@/lib/onDevice/catalog";

export interface OnDeviceModelInfo {
  model: string;
  bytes: number;
  capabilities: string[];
}

export interface OnDeviceStats {
  promptTokens: number;
  generatedTokens: number;
  tokensPerSecond: number;
  loadSeconds: number;
  peakMemoryBytes: number;
  events: number;
  // "complete", or why the reply was cut short to keep the app alive: it left the foreground (iOS forbids GPU work in
  // the background) or free memory ran low.
  stopReason: "complete" | "inactive" | "lowMemory";
}

export interface OnDeviceTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface PullProgress {
  model: string;
  completed: number;
  total: number;
}

// A download an earlier launch began and did not finish.
export interface UnfinishedPull {
  model: string;
  completed: number;
  // 0 when it was begun by a version that did not write it down.
  total: number;
  // Not paused by the user, and either still transferring or all in and only to be installed.
  isActive: boolean;
}

export interface GenerateEvent {
  requestId: string;
  kind: "content" | "thinking";
  text: string;
}

interface Subscription {
  remove: () => void;
}

interface OnDeviceLLMModule {
  isSupported: () => boolean;
  listInstalled: () => OnDeviceModelInfo[];
  catalog: (models: readonly string[]) => Promise<OnDeviceModelInfo[]>;
  // The most bytes a loaded model may hold here; a native build without it does not say.
  memoryBudget?: () => number;
  pull: (model: string) => Promise<{ model: string; bytes: number }>;
  remove: (model: string) => Promise<void>;
  // Added after the first builds: an older native build has none, and the calls below say so rather than throw.
  supportsPause?: () => boolean;
  pausePull?: (model: string) => Promise<void>;
  cancelPull?: (model: string) => Promise<void>;
  unfinishedPulls?: () => Promise<UnfinishedPull[]>;
  prepare: (model: string) => Promise<boolean>;
  generate: (
    requestId: string,
    model: string,
    messages: OnDeviceTurn[],
    think: boolean | null,
    maxTokens: number,
  ) => Promise<OnDeviceStats>;
  cancel: (requestId: string) => Promise<void>;
  addListener(
    event: "onPullProgress",
    listener: (event: PullProgress) => void,
  ): Subscription;
  addListener(
    event: "onGenerateEvent",
    listener: (event: GenerateEvent) => void,
  ): Subscription;
}

const native = requireOptionalNativeModule<OnDeviceLLMModule>("OnDeviceLLM");

// The cloud never serves a `-mlx` tag, so it alone marks a stored name as on-device before the installed list loads.
// GGUF builds carry no such tag, so on Android the curated list names them.
const ON_DEVICE_TAG = /:[^:]*-mlx(-bf16)?$/;
const ANDROID_BUILDS: ReadonlySet<string> = new Set(ON_DEVICE_CATALOG_ANDROID);

export function isOnDeviceModelName(name: string): boolean {
  return (
    isAppleIntelligenceModel(name) ||
    ON_DEVICE_TAG.test(name) ||
    (ON_DEVICE_CATALOG === ON_DEVICE_CATALOG_ANDROID && ANDROID_BUILDS.has(name))
  );
}

export function isOnDeviceSupported(): boolean {
  return native?.isSupported() ?? false;
}

export function listInstalledOnDeviceModels(): OnDeviceModelInfo[] {
  return native?.listInstalled() ?? [];
}

// Checks a curated list of Ollama tags against the registry and keeps the ones this phone can hold and run.
export async function fetchOnDeviceCatalog(
  models: readonly string[],
): Promise<OnDeviceModelInfo[]> {
  return native ? native.catalog(models) : [];
}

// Null when the native build cannot say: nothing is called too big on a guess.
export function onDeviceMemoryBudget(): number | null {
  return native?.memoryBudget?.() ?? null;
}

export async function pullOnDeviceModel(
  model: string,
  onProgress: (progress: PullProgress) => void,
): Promise<void> {
  if (!native) throw new Error("On-device models are not available here");
  const subscription = native.addListener("onPullProgress", (event) => {
    if (event.model === model) onProgress(event);
  });
  try {
    await native.pull(model);
  } finally {
    subscription.remove();
  }
}

// Whether a download can be paused and carried on later; the Android download service can only be cancelled.
export function canPauseOnDevicePull(): boolean {
  return native?.supportsPause?.() ?? false;
}

// Stops the transfer and keeps the files already verified; pulling the same model again carries on from them.
export async function pauseOnDevicePull(model: string): Promise<void> {
  await native?.pausePull?.(model);
}

// Stops the transfer and deletes what it downloaded. Without native support it falls back to a removal, which does
// the same thing.
export async function cancelOnDevicePull(model: string): Promise<void> {
  if (native?.cancelPull) await native.cancelPull(model);
  else await native?.remove(model);
}

// The downloads on disk that no running pull may be showing: each can be pulled again, which carries on, or cancelled.
export async function listUnfinishedOnDevicePulls(): Promise<UnfinishedPull[]> {
  return (await native?.unfinishedPulls?.()) ?? [];
}

// Loads an installed model and runs it once, so the next message skips the load and GPU kernel setup.
// Resolves false when nothing was done (unsupported, not installed, app in background, or a reply running).
export async function prepareOnDeviceModel(model: string): Promise<boolean> {
  if (!native || !isOnDeviceModelName(model)) return false;
  const isInstalled = native.listInstalled().some((m) => m.model === model);
  if (!isInstalled) return false;
  return native.prepare(model);
}

export async function removeOnDeviceModel(model: string): Promise<void> {
  await native?.remove(model);
}

export function subscribeOnDeviceGeneration(
  requestId: string,
  listener: (event: GenerateEvent) => void,
): Subscription {
  if (!native) return { remove: (): void => undefined };
  return native.addListener("onGenerateEvent", (event) => {
    if (event.requestId === requestId) listener(event);
  });
}

export async function generateOnDevice(
  requestId: string,
  model: string,
  messages: OnDeviceTurn[],
  think: boolean | undefined,
  maxTokens: number,
): Promise<OnDeviceStats> {
  if (!native) throw new Error("On-device models are not available here");
  return native.generate(requestId, model, messages, think ?? null, maxTokens);
}

export async function cancelOnDeviceGeneration(
  requestId: string,
): Promise<void> {
  await native?.cancel(requestId);
}
