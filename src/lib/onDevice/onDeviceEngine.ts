// Loads a downloaded model, runs it and lets it go: one engine, shared by every chat. Without the native module a
// load resolves false and a reply throws.

import {
  ON_DEVICE_ASIDE_MAX_TOKENS,
  ON_DEVICE_UNLOAD_DELAY_MS,
} from "@/lib/constants/magic-numbers";
import { isIOS } from "@/lib/device/platform";
import { isAppleIntelligenceModel } from "@/lib/onDevice/appleIntelligence";
import {
  isOnDeviceModelName,
  native,
  type GenerateEvent,
  type NativeTurn,
  type OnDeviceOpening,
  type OnDeviceStats,
  type OnDeviceTurn,
  type Subscription,
} from "@/lib/onDevice/onDeviceLLM";

let runningReplies = 0;
// True from before a load starts until the engine has let go, so it never says no while the memory is taken.
let mayHoldModel = false;

export function mayHoldOnDeviceModel(): boolean {
  return mayHoldModel;
}

const idleListeners = new Set<() => void>();

// Called each time the last local reply (or chat title) ends: a model that could not be prepared meanwhile can be now.
export function subscribeOnDeviceIdle(listener: () => void): Subscription {
  idleListeners.add(listener);
  return { remove: (): void => void idleListeners.delete(listener) };
}

// One at a time, and only the last one asked for: flipping through models must not load each of them in turn.
let prepareQueue: Promise<unknown> = Promise.resolve();
let lastAsked: string | undefined;

// Whether the engine can read a chat before its next message is sent.
export function canReadAheadOnDevice(model: string): boolean {
  return (
    isIOS() && isOnDeviceModelName(model) && !isAppleIntelligenceModel(model)
  );
}

// Loads and warms an installed model, then reads the opening if there is one; a message sent meanwhile takes that over.
// Resolves false when nothing was done (not installed, app not active, engine busy, another model asked for since).
export async function prepareOnDeviceModel(
  model: string,
  opening?: OnDeviceOpening,
): Promise<boolean> {
  const engine = native;
  if (!engine || !isOnDeviceModelName(model)) return false;
  lastAsked = model;
  const run = prepareQueue.then(async (): Promise<boolean> => {
    if (model !== lastAsked) return false;
    const isInstalled = engine.listInstalled().some((m) => m.model === model);
    if (!isInstalled) return false;
    mayHoldModel = true;
    return opening
      ? engine.prepare(model, opening.turns, opening.think)
      : engine.prepare(model);
  });
  // The caller gets the failure; the queue only needs to know the turn is over.
  prepareQueue = run.catch(() => undefined);
  return run;
}

let holds = 0;
let unloadTimer: ReturnType<typeof setTimeout> | undefined;

function unloadIfUnused(): void {
  const engine = native;
  if (!engine) return;
  // In the prepare queue, so a model asked for meanwhile is loaded after the old one goes, never dropped by it.
  prepareQueue = prepareQueue
    .then(async () => {
      if (holds > 0 || runningReplies > 0) return;
      await engine.unload();
      // A reply that began meanwhile loads its model again.
      mayHoldModel = runningReplies > 0;
    })
    .catch((err: unknown) =>
      console.warn("onDeviceEngine: unload failed", err),
    );
}

function scheduleUnload(): void {
  clearTimeout(unloadTimer);
  unloadTimer = setTimeout(unloadIfUnused, ON_DEVICE_UNLOAD_DELAY_MS);
}

// Held while the chat on screen uses a downloaded model. Once nobody does, the one in memory is let go after a while,
// so going through chats or trying a cloud model does not load it twice.
export function holdOnDeviceModel(): Subscription {
  holds += 1;
  clearTimeout(unloadTimer);
  let isHeld = true;
  return {
    remove: (): void => {
      if (!isHeld) return;
      isHeld = false;
      holds -= 1;
      if (holds === 0) scheduleUnload();
    },
  };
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
  // A request beside the chat, like its title: the engine keeps the chat's own prompt ready for its next message, and
  // `maxTokens` cannot pass the aside's own short cap.
  isAside = false,
): Promise<OnDeviceStats> {
  if (!native) throw new Error("On-device models are not available here");
  const firstKept = messages.length - keptTurns;
  const turns = messages.map(
    (turn, index): NativeTurn =>
      index >= firstKept
        ? { ...turn, kept: "true", ...(isAside && { aside: "true" }) }
        : turn,
  );
  runningReplies += 1;
  mayHoldModel = true;
  try {
    return await native.generate(
      requestId,
      model,
      turns,
      think ?? null,
      isAside ? Math.min(maxTokens, ON_DEVICE_ASIDE_MAX_TOKENS) : maxTokens,
    );
  } finally {
    runningReplies -= 1;
    if (runningReplies === 0) {
      idleListeners.forEach((listener) => listener());
      // It kept the model past the moment its chat was left.
      if (holds === 0) scheduleUnload();
    }
  }
}

export async function cancelOnDeviceGeneration(
  requestId: string,
): Promise<void> {
  await native?.cancel(requestId);
}
