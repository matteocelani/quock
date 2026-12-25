// Apple Intelligence: the system model on iPhone 15 Pro and later (iOS 26+), through the local AppleIntelligence module.
// The module is optional, so Android, the simulator and Jest read "notEligible" and every call no-ops.

import { requireOptionalNativeModule } from "expo";
import { isIOS } from "@/lib/device/platform";
import type {
  GenerateEvent,
  OnDeviceStats,
  OnDeviceTurn,
} from "@/lib/onDevice/onDeviceLLM";

// The model name a chat pins; it is not an Ollama tag, so nothing else can collide with it.
export const APPLE_INTELLIGENCE_MODEL = "apple-intelligence";
// Its name wherever a person reads it: the header pill, the picker card, a search match.
export const APPLE_INTELLIGENCE_LABEL = "Apple Intelligence";

export type AppleIntelligenceState =
  | "available"
  | "off"
  | "notEligible"
  | "preparing";

interface Subscription {
  remove: () => void;
}

interface AppleIntelligenceNativeModule {
  availability: () => string;
  prewarm: () => Promise<boolean>;
  generate: (
    requestId: string,
    messages: OnDeviceTurn[],
    keptTurns: number,
    maxTokens: number,
  ) => Promise<OnDeviceStats>;
  cancel: (requestId: string) => Promise<void>;
  addListener(
    event: "onGenerateEvent",
    listener: (event: GenerateEvent) => void,
  ): Subscription;
}

const native =
  isIOS()
    ? requireOptionalNativeModule<AppleIntelligenceNativeModule>(
        "AppleIntelligence",
      )
    : null;

export function isAppleIntelligenceModel(name: string): boolean {
  return name === APPLE_INTELLIGENCE_MODEL;
}

export function parseAppleIntelligenceState(
  raw: string | undefined,
): AppleIntelligenceState {
  return raw === "available" || raw === "off" || raw === "preparing"
    ? raw
    : "notEligible";
}

export function readAppleIntelligenceState(): AppleIntelligenceState {
  if (!native) return "notEligible";
  try {
    return parseAppleIntelligenceState(native.availability());
  } catch (err) {
    console.warn("[apple-intelligence] availability check failed:", err);
    return "notEligible";
  }
}

// Asks iOS to load its model ahead of the first message. False where Apple Intelligence cannot run right now.
export async function prewarmAppleIntelligence(): Promise<boolean> {
  return native ? native.prewarm() : false;
}

export function subscribeAppleIntelligenceGeneration(
  requestId: string,
  listener: (event: GenerateEvent) => void,
): Subscription {
  if (!native) return { remove: (): void => undefined };
  return native.addListener("onGenerateEvent", (event) => {
    if (event.requestId === requestId) listener(event);
  });
}

export async function generateAppleIntelligence(
  requestId: string,
  messages: OnDeviceTurn[],
  // How many of the last turns are never dropped to fit the model's window.
  keptTurns: number,
  maxTokens: number,
): Promise<OnDeviceStats> {
  if (!native) throw new Error("Apple Intelligence is not available here");
  return native.generate(requestId, messages, keptTurns, maxTokens);
}

export async function cancelAppleIntelligenceGeneration(
  requestId: string,
): Promise<void> {
  await native?.cancel(requestId);
}
