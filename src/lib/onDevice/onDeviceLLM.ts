// Runs Ollama models on the phone: MLX on iPhone, iPad and Mac, llama.cpp (GGUF) on Android.
// The native module is optional, so the simulator and Jest see `isOnDeviceSupported() === false` and calls no-op.

import { requireOptionalNativeModule } from "expo";
import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import {
  ON_DEVICE_CATALOG,
  ON_DEVICE_CATALOG_ANDROID,
} from "@/lib/onDevice/catalog";
import { useLocalModelNamesStore } from "@/lib/stores/localModelNames.store";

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
  // "complete", or why the reply was cut short: the app left the foreground (iOS forbids GPU work there), memory ran
  // low, the context window filled up (Apple Intelligence, Android), or its length cap was reached (Apple Intelligence).
  stopReason: "complete" | "inactive" | "lowMemory" | "contextFull" | "length";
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

export interface GenerateEvent {
  requestId: string;
  kind: "content" | "thinking";
  text: string;
}

interface Subscription {
  remove: () => void;
}

// The mark travels inside the message, as a string: a sixth argument or another type would make iOS and older builds
// refuse the call, while a key they do not know is ignored.
interface NativeTurn extends OnDeviceTurn {
  kept?: "true";
}

interface OnDeviceLLMModule {
  isSupported: () => boolean;
  listInstalled: () => OnDeviceModelInfo[];
  catalog: (models: readonly string[]) => Promise<OnDeviceModelInfo[]>;
  // The most bytes a loaded model may hold here; a native build without it does not say.
  memoryBudget?: () => number;
  pull: (model: string) => Promise<{ model: string; bytes: number }>;
  remove: (model: string) => Promise<void>;
  // Added after the first builds: an older native build has neither, and the calls below say so rather than throw.
  supportsPause?: () => boolean;
  pausePull?: (model: string) => Promise<void>;
  cancelPull?: (model: string) => Promise<void>;
  prepare: (model: string) => Promise<boolean>;
  generate: (
    requestId: string,
    model: string,
    messages: NativeTurn[],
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

// The cloud never serves a `-mlx` tag, so it marks a name as on-device even on a phone that never held that model.
// GGUF builds carry no such tag, so on Android the curated list names them.
const ON_DEVICE_TAG = /:[^:]*-mlx(-bf16)?$/;
const ANDROID_BUILDS: ReadonlySet<string> = new Set(ON_DEVICE_CATALOG_ANDROID);

let hasReadInstalled = false;

// Any other tag is local once this phone has held it. The disk is read once per launch, for models downloaded before
// names were kept; every later download is remembered as it lands, so a render costs no native call.
function hasBeenInstalled(name: string): boolean {
  if (!hasReadInstalled) {
    try {
      listInstalledOnDeviceModels();
      hasReadInstalled = true;
    } catch (err) {
      console.warn("[on-device] could not list the installed models:", err);
    }
  }
  return useLocalModelNamesStore.getState().names.includes(name);
}

// Decides phone or cloud from a name alone. A bare name on both sides is local, even in a chat that picked the cloud
// one before the download: only picks made since then store the twin's `-cloud` spelling (`mergeAvailableModels`).
export function isOnDeviceModelName(name: string): boolean {
  return (
    isAppleIntelligenceModel(name) ||
    ON_DEVICE_TAG.test(name) ||
    (ON_DEVICE_CATALOG === ON_DEVICE_CATALOG_ANDROID && ANDROID_BUILDS.has(name)) ||
    hasBeenInstalled(name)
  );
}

// Asked once: the answer never changes, each ask creates a Metal device, and the composer's hooks read it per keystroke.
let isSupported: boolean | undefined;

// This engine alone, for what is downloaded; whether any local model can run here is `useOnDeviceSupport`'s answer.
export function isOnDeviceSupported(): boolean {
  isSupported ??= native?.isSupported() ?? false;
  return isSupported;
}

export function listInstalledOnDeviceModels(): OnDeviceModelInfo[] {
  const installed = native?.listInstalled() ?? [];
  useLocalModelNamesStore.getState().remember(installed.map((m) => m.model));
  return installed;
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
    useLocalModelNamesStore.getState().remember([model]);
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
  // How many of the last turns are never dropped to fit the model's window.
  keptTurns: number,
): Promise<OnDeviceStats> {
  if (!native) throw new Error("On-device models are not available here");
  const firstKept = messages.length - keptTurns;
  const turns = messages.map(
    (turn, index): NativeTurn =>
      index >= firstKept ? { ...turn, kept: "true" } : turn,
  );
  return native.generate(requestId, model, turns, think ?? null, maxTokens);
}

export async function cancelOnDeviceGeneration(
  requestId: string,
): Promise<void> {
  await native?.cancel(requestId);
}
