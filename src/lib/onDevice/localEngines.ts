// The engines that run on the device, one row each. What sets them apart is asked here, never by name elsewhere: a new
// engine is a new row, its answer in `engineOf`, and its model's name in `isOnDeviceModelName`.

import { isIOS } from "@/lib/device/platform";
import {
  cancelAppleIntelligenceGeneration,
  generateAppleIntelligence,
  isAppleIntelligenceModel,
  prewarmAppleIntelligence,
  subscribeAppleIntelligenceGeneration,
} from "@/lib/onDevice/appleIntelligence";
import {
  cancelOnDeviceGeneration,
  generateOnDevice,
  holdOnDeviceModel,
  prepareOnDeviceModel,
  subscribeOnDeviceGeneration,
} from "@/lib/onDevice/onDeviceEngine";
import {
  isOnDeviceModelName,
  type GenerateEvent,
  type OnDeviceOpening,
  type OnDeviceStats,
  type OnDeviceTurn,
  type Subscription,
} from "@/lib/onDevice/onDeviceLLM";

export interface LocalReply {
  requestId: string;
  model: string;
  turns: OnDeviceTurn[];
  // How many of the last turns are never dropped to fit the model's window.
  keptTurns: number;
  maxTokens: number;
  think: boolean;
  isAside: boolean;
}

export interface LocalEngine {
  // Goes on from the last word of a half answer left as the last turn. The others need the ask in words, and small
  // models answer that by repeating their last sentence.
  canResume: boolean;
  // Can read a chat before its next message is sent.
  canReadAhead: boolean;
  // Never opens with a space, so a reply stopped on a bare word had its next word glued on by Continue.
  needsWholeWords: boolean;
  // One reply at a time, whichever chat asks: the next one waits, and its chat says so.
  isShared: boolean;
  prepare: (model: string, opening?: OnDeviceOpening) => Promise<boolean>;
  // For an engine that keeps its model in memory until nobody holds it.
  hold?: () => Subscription;
  subscribe: (
    requestId: string,
    listener: (event: GenerateEvent) => void,
  ) => Subscription;
  generate: (reply: LocalReply) => Promise<OnDeviceStats>;
  cancel: (requestId: string) => Promise<void>;
}

const APPLE_INTELLIGENCE: LocalEngine = {
  canResume: false,
  canReadAhead: false,
  needsWholeWords: true,
  isShared: false,
  prepare: prewarmAppleIntelligence,
  subscribe: subscribeAppleIntelligenceGeneration,
  generate: (r) =>
    generateAppleIntelligence(r.requestId, r.turns, r.keptTurns, r.maxTokens),
  cancel: cancelAppleIntelligenceGeneration,
};

const LLAMA_CPP: LocalEngine = {
  canResume: false,
  canReadAhead: false,
  needsWholeWords: false,
  isShared: true,
  prepare: prepareOnDeviceModel,
  hold: holdOnDeviceModel,
  subscribe: subscribeOnDeviceGeneration,
  generate: (r) =>
    generateOnDevice(
      r.requestId,
      r.model,
      r.turns,
      r.think,
      r.maxTokens,
      r.keptTurns,
      r.isAside,
    ),
  cancel: cancelOnDeviceGeneration,
};

const MLX: LocalEngine = { ...LLAMA_CPP, canResume: true, canReadAhead: true };

// The engine that runs a model, or null for a model in the cloud.
export function engineOf(model: string): LocalEngine | null {
  if (isAppleIntelligenceModel(model)) return APPLE_INTELLIGENCE;
  if (!isOnDeviceModelName(model)) return null;
  return isIOS() ? MLX : LLAMA_CPP;
}
