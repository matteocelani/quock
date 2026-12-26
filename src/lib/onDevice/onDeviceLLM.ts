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
  // "complete", or why the reply was cut short: it reached its token cap, was cancelled (by Stop, or its model was
  // removed), went to the background (iOS forbids GPU work there), ran low on memory, or filled the context window.
  stopReason: "complete" | "length" | "cancelled" | "inactive" | "lowMemory" | "contextFull";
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

// The mark travels inside the message, as a string: a sixth argument or another type would make older builds refuse
// the call, while a key they do not know is ignored.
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
  // Added after the first builds: an older native build has none, and the calls below say so rather than throw.
  supportsPause?: () => boolean;
  pausePull?: (model: string) => Promise<void>;
  cancelPull?: (model: string) => Promise<void>;
  unfinishedPulls?: () => Promise<UnfinishedPull[]>;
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

// The downloads on disk that no running pull may be showing: each can be pulled again, which carries on, or cancelled.
export async function listUnfinishedOnDevicePulls(): Promise<UnfinishedPull[]> {
  return (await native?.unfinishedPulls?.()) ?? [];
}

let runningReplies = 0;
const idleListeners = new Set<() => void>();

// Called each time the last local reply (or chat title) ends: a model that could not be prepared meanwhile can be now.
export function subscribeOnDeviceIdle(listener: () => void): Subscription {
  idleListeners.add(listener);
  return { remove: (): void => void idleListeners.delete(listener) };
}

// One at a time, and only the last one asked for: flipping through models must not load each of them in turn.
let prepareQueue: Promise<unknown> = Promise.resolve();
let lastPrepare = 0;

// Loads an installed model and runs it once, so the next message skips the load and GPU kernel setup.
// Resolves false when nothing was done (unsupported, not installed, app not active, a reply running, or another model
// asked for since); asking again once the app is active and idle is up to the caller.
export async function prepareOnDeviceModel(model: string): Promise<boolean> {
  const engine = native;
  if (!engine || !isOnDeviceModelName(model)) return false;
  lastPrepare += 1;
  const turn = lastPrepare;
  const run = prepareQueue.then(async (): Promise<boolean> => {
    if (turn !== lastPrepare) return false;
    const isInstalled = engine.listInstalled().some((m) => m.model === model);
    return isInstalled ? engine.prepare(model) : false;
  });
  // The caller gets the failure; the queue only needs to know the turn is over.
  prepareQueue = run.catch(() => undefined);
  return run;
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
  runningReplies += 1;
  try {
    return await native.generate(requestId, model, turns, think ?? null, maxTokens);
  } finally {
    runningReplies -= 1;
    if (runningReplies === 0) idleListeners.forEach((listener) => listener());
  }
}

export async function cancelOnDeviceGeneration(
  requestId: string,
): Promise<void> {
  await native?.cancel(requestId);
}
